import { DI, DependencyScope, Injectable, Service } from '@celosiajs/core'

import postgres from '@prisma/orm-postgres/runtime'
import { contractFromJson } from '@prisma/orm-postgres/static'
import { AsyncLocalStorage } from 'async_hooks'

import ConfigurationService from 'Modules/Configuration/ConfigurationService'

import type { Contract } from '../../prisma/contract.d'
import contractJson from '../../prisma/contract.json' with { type: 'json' }

const createDbClient = (url: string, log: { warn: (message: string, meta?: unknown) => void }) =>
	postgres({
		contract: contractFromJson<Contract>(contractJson),
		url,
		verifyContractSignature: 'onFirstUse',
		log: {
			warn: event => log.warn('Prisma runtime warning.', event),
		},
	})

export type DbClient = ReturnType<typeof createDbClient>
export type DbTx = Parameters<Parameters<DbClient['transaction']>[0]>[0]

@Injectable(DependencyScope.Singleton)
class DatabaseService extends Service {
	private _db: DbClient

	private asyncLocalStorage = new AsyncLocalStorage<DbTx>()

	constructor(configurationService = DI.get(ConfigurationService)) {
		super('DatabaseService')

		this._db = createDbClient(configurationService.configurations.databaseUrl, this.logger)
	}

	async connect() {
		this.logger.info('Init.')

		try {
			await this._db.connect()

			const isReady = await this.isReady()

			if (!isReady) {
				throw new Error('Database is not ready')
			}

			this.logger.info('Connected.')
		} catch (error) {
			this.logger.error('Prisma failed to connect to the database.', error)

			const { default: OnShutdown } = await import('Utils/OnShutdown/OnShutdown')

			await OnShutdown(undefined, 1)
		}
	}

	async disconnect() {
		this.logger.info('Disconnecting.')

		await this._db.close()

		this.logger.info('Disconnected.')
	}

	public async isReady() {
		try {
			await this._db.query(
				this._db.raw.sql`SELECT 1 AS ok`.returnsRow({ ok: 'pg/int4@1' }).build(),
			)

			return true
		} catch (error) {
			this.logger.error('Ready check failed.', error)

			return false
		}
	}

	/**
	 * Always returns the current active transaction context if inside a transaction,
	 * or the root Prisma 8 client if outside.
	 */
	get client(): DbClient | DbTx {
		return this.asyncLocalStorage.getStore() ?? this._db
	}

	/**
	 * Reusable Unit of Work transaction runner.
	 * Joins the existing transaction if one is already active.
	 */
	async transaction<T>(fn: (tx: DbTx) => Promise<T>): Promise<T> {
		const currentTx = this.asyncLocalStorage.getStore()

		if (currentTx) return await fn(currentTx)

		return await this._db.transaction(async tx => {
			return await this.asyncLocalStorage.run(tx, async () => {
				return await fn(tx)
			})
		})
	}
}

export default DatabaseService
