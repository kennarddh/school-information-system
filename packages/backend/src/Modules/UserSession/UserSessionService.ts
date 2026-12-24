import { DI, Injectable, Service } from '@celosiajs/core'

import type { ResultType } from '@prisma/orm-postgres/components/runtime'
import { and } from '@prisma/orm-postgres/orm-client'
import {
	ApiErrorResource,
	SortOrder,
	UserSessionSortField,
} from '@school-information-system/common'

import { NotFoundError, UnauthorizedError } from 'Errors'

import DatabaseService from 'Modules/Database/DatabaseService'
import { buildPrismaPagination, handlePrismaError } from 'Modules/Database/PrismaUtils'

import { FindManyOptions } from '../../Types/ServiceTypes'
import ConfigurationService from '../Configuration/ConfigurationService'

export type UserSession = ResultType<UserSessionService['baseQuery']>

export interface UserSessionCreateData {
	ipAddress: string
	userId: bigint
	expireAt: Date
}

export interface UserSessionFilterOptions {
	userId?: bigint
	includeInactive?: boolean
}

export interface UserSessionFindManyOptions extends FindManyOptions<UserSessionSortField> {
	filter?: UserSessionFilterOptions
}

@Injectable()
class UserSessionService extends Service {
	constructor(
		private db = DI.get(DatabaseService),
		private configurationService = DI.get(ConfigurationService),
	) {
		super('UserSessionService')
	}

	private get baseQuery() {
		return this.db.client.orm.public.UserSession.select(
			'id',
			'refreshTokenJti',
			'ipAddress',
			'loggedOutAt',
			'revokedAt',
			'expireAt',
			'lastRefreshAt',
			'createdAt',
		).include('user', u => u.select('id', 'name'))
	}

	private generateJti() {
		return crypto.randomUUID()
	}

	async findById(id: bigint): Promise<UserSession> {
		try {
			const session = await this.baseQuery.where({ id }).first()

			if (!session) throw new NotFoundError(ApiErrorResource.UserSession)

			return session
		} catch (error) {
			handlePrismaError(error, ApiErrorResource.UserSession)
		}
	}

	async findMany(options: UserSessionFindManyOptions = {}) {
		const { offset, limit } = buildPrismaPagination(
			options.pagination,
			this.configurationService.configurations.pagination.defaultLimit,
			this.configurationService.configurations.pagination.defaultMaxLimit,
		)

		const userId = options.filter?.userId
		const includeInactive = options.filter?.includeInactive
		const sortField = options.sort?.field
		const isDesc = options.sort?.order === SortOrder.Descending

		const filteredQuery = this.db.client.orm.public.UserSession.with(
			q => userId !== undefined && q.where({ userId }),
		).with(
			q =>
				includeInactive !== true &&
				q.where(s =>
					and(s.expireAt.gte(new Date()), s.revokedAt.isNull(), s.loggedOutAt.isNull()),
				),
		)

		const [{ total }, userSessions] = await Promise.all([
			filteredQuery.aggregate(agg => ({ total: agg.count() })),
			filteredQuery
				.select(
					'id',
					'refreshTokenJti',
					'ipAddress',
					'loggedOutAt',
					'revokedAt',
					'expireAt',
					'lastRefreshAt',
					'createdAt',
				)
				.include('user', u => u.select('id', 'name'))
				.orderBy(s => {
					switch (sortField) {
						case UserSessionSortField.CreatedAt:
							return isDesc ? s.createdAt.desc() : s.createdAt.asc()
						case UserSessionSortField.LastRefreshAt:
							return isDesc ? s.lastRefreshAt.desc() : s.lastRefreshAt.asc()
						case UserSessionSortField.ExpireAt:
							return isDesc ? s.expireAt.desc() : s.expireAt.asc()
						default:
							return s.id.asc()
					}
				})
				.offset(offset)
				.limit(limit)
				.all(),
		])

		return {
			pagination: {
				page: options.pagination?.page ?? 0,
				limit,
				total,
			},
			items: userSessions,
		}
	}

	async create(data: UserSessionCreateData) {
		try {
			return await this.db.client.orm.public.UserSession.create({
				ipAddress: data.ipAddress,
				userId: data.userId,
				expireAt: data.expireAt,
				refreshTokenJti: this.generateJti(),
			})
		} catch (error) {
			handlePrismaError(error, ApiErrorResource.UserSession)
		}
	}

	async revoke(id: bigint) {
		try {
			const updated = await this.db.client.orm.public.UserSession.where({ id }).updateFirst({
				revokedAt: new Date(),
			})

			if (!updated) throw new NotFoundError(ApiErrorResource.UserSession)
		} catch (error) {
			handlePrismaError(error, ApiErrorResource.UserSession)
		}
	}

	async revokeAllByUserId(userId: bigint) {
		try {
			await this.db.client.orm.public.UserSession.where(s =>
				and(
					s.userId.eq(userId),
					s.revokedAt.isNull(),
					s.loggedOutAt.isNull(),
					s.expireAt.gte(new Date()),
				),
			).updateAndCount({
				revokedAt: new Date(),
			})
		} catch (error) {
			handlePrismaError(error, ApiErrorResource.UserSession)
		}
	}

	async logout(id: bigint) {
		try {
			const updated = await this.db.client.orm.public.UserSession.where(s =>
				and(s.id.eq(id), s.loggedOutAt.isNull(), s.revokedAt.isNull()),
			).updateFirst({
				loggedOutAt: new Date(),
			})

			if (!updated) throw new NotFoundError(ApiErrorResource.UserSession)
		} catch (error) {
			handlePrismaError(error, ApiErrorResource.UserSession)
		}
	}

	public isSessionActive(
		userSession: Pick<UserSession, 'revokedAt' | 'loggedOutAt' | 'expireAt'>,
	) {
		if (userSession.revokedAt !== null) return false
		if (userSession.loggedOutAt !== null) return false

		// Leeway is used to account for clock skew and minor network latency.
		if (
			userSession.expireAt.getTime() <
			new Date().getTime() -
				this.configurationService.configurations.tokens.refresh.clockTolerance * 1000
		)
			return false

		return true
	}

	async refresh(id: bigint, expireAt: Date) {
		try {
			const updated = await this.db.client.orm.public.UserSession.where({ id }).updateFirst({
				lastRefreshAt: new Date(),
				refreshTokenJti: this.generateJti(),
				expireAt,
			})

			if (!updated) throw new NotFoundError(ApiErrorResource.UserSession)

			return updated
		} catch (error) {
			handlePrismaError(error, ApiErrorResource.UserSession)
		}
	}

	async getSessionDetails(id: bigint) {
		const session = await this.db.client.orm.public.UserSession.where({ id })
			.include('user')
			.first()

		if (!session || !this.isSessionActive(session)) {
			throw new UnauthorizedError('Session is invalid or expired.')
		}

		return session
	}
}

export default UserSessionService
