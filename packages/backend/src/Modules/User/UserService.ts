import { DI, Injectable, Service } from '@celosiajs/core'

import type { ResultType } from '@prisma/orm-postgres/components/runtime'
import { or } from '@prisma/orm-postgres/orm-client'
import { ApiErrorResource, SortOrder, UserSortField } from '@school-information-system/common'

import { DeepPartialAndUndefined } from 'Types/Types'

import RemoveUndefinedValueFromObject from 'Utils/RemoveUndefinedValueFromObject'

import { NotFoundError } from 'Errors'

import DatabaseService from 'Modules/Database/DatabaseService'
import { buildPrismaPagination, handlePrismaError } from 'Modules/Database/PrismaUtils'

import { FindManyOptions } from '../../Types/ServiceTypes'
import PasswordHashService from '../Auth/PasswordHashService'
import ConfigurationService from '../Configuration/ConfigurationService'

export type User = ResultType<UserService['baseQuery']>

export interface UserCreateData {
	name: string
	username: string
	password: string
	createdById?: bigint
}

export interface UserUpdateData {
	name?: string
}

export interface UserFilterOptions {
	search?: string
}

export interface UserFindManyOptions extends FindManyOptions<UserSortField> {
	filter?: UserFilterOptions
}

@Injectable()
class UserService extends Service {
	constructor(
		private db = DI.get(DatabaseService),
		private passwordHashService = DI.get(PasswordHashService),
		private configurationService = DI.get(ConfigurationService),
	) {
		super('UserService')
	}

	private get baseQuery() {
		return this.db.client.orm.public.User.select(
			'id',
			'username',
			'password',
			'name',
			'createdAt',
			'updatedAt',
		).include('createdBy', u => u.select('id', 'name'))
	}

	async findById(id: bigint): Promise<User> {
		try {
			const user = await this.baseQuery.where({ id }).first()

			if (!user) throw new NotFoundError(ApiErrorResource.User)

			return user
		} catch (error) {
			handlePrismaError(error, ApiErrorResource.User)
		}
	}

	async findByUsername(username: string): Promise<User | null> {
		return await this.baseQuery.where({ username }).first()
	}

	async findMany(options: UserFindManyOptions = {}) {
		const { offset, limit } = buildPrismaPagination(
			options.pagination,
			this.configurationService.configurations.pagination.defaultLimit,
			this.configurationService.configurations.pagination.defaultMaxLimit,
		)

		const search = options.filter?.search
		const sortField = options.sort?.field
		const isDesc = options.sort?.order === SortOrder.Descending

		const filteredQuery = this.db.client.orm.public.User.with(
			q =>
				search !== undefined &&
				search !== '' &&
				q.where(u => or(u.name.ilike(`%${search}%`), u.username.ilike(`%${search}%`))),
		)

		const [{ total }, users] = await Promise.all([
			filteredQuery.aggregate(agg => ({ total: agg.count() })),
			filteredQuery
				.select('id', 'username', 'password', 'name', 'createdAt', 'updatedAt')
				.include('createdBy', u => u.select('id', 'name'))
				.orderBy(u => {
					switch (sortField) {
						case UserSortField.Name:
							return isDesc ? u.name.desc() : u.name.asc()
						case UserSortField.CreatedAt:
							return isDesc ? u.createdAt.desc() : u.createdAt.asc()
						default:
							return u.id.asc()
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
			items: users,
		}
	}

	async create(data: UserCreateData) {
		const passwordDigest = await this.passwordHashService.hash(data.password)

		try {
			return await this.db.client.orm.public.User.create({
				name: data.name,
				username: data.username,
				password: passwordDigest,
				...(data.createdById !== undefined ? { createdById: data.createdById } : {}),
			})
		} catch (error) {
			handlePrismaError(error, ApiErrorResource.User)
		}
	}

	async updatePassword(id: bigint, newPassword: string) {
		const passwordDigest = await this.passwordHashService.hash(newPassword)

		try {
			const updated = await this.db.client.orm.public.User.where({ id }).updateFirst({
				password: passwordDigest,
			})

			if (!updated) throw new NotFoundError(ApiErrorResource.User)
		} catch (error) {
			handlePrismaError(error, ApiErrorResource.User)
		}
	}

	async update(id: bigint, data: DeepPartialAndUndefined<UserUpdateData>) {
		const updateData = RemoveUndefinedValueFromObject(data)

		if (Object.keys(updateData).length === 0) return

		try {
			const updated = await this.db.client.orm.public.User.where({ id }).updateFirst(
				updateData,
			)

			if (!updated) throw new NotFoundError(ApiErrorResource.User)
		} catch (error) {
			handlePrismaError(error, ApiErrorResource.User)
		}
	}
}

export default UserService
