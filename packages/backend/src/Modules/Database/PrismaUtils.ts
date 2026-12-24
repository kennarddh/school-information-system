import { ApiErrorResource } from '@school-information-system/common'

import RemoveUndefinedValueFromObject from 'Utils/RemoveUndefinedValueFromObject'

import { BusinessRuleError, ConflictError, NotFoundError } from 'Errors'

interface PgLikeError {
	sqlState?: string
	constraint?: string
	table?: string
	detail?: string
	cause?: unknown
}

function getPgError(error: unknown): PgLikeError | undefined {
	if (typeof error !== 'object' || error === null) return undefined

	const candidate = error as PgLikeError

	if (typeof candidate.sqlState === 'string') return candidate

	if (candidate.cause !== undefined) return getPgError(candidate.cause)

	return undefined
}

export function handlePrismaError(
	error: unknown,
	resource: ApiErrorResource,
	contextData?: Record<string, string | number | bigint | undefined>,
): never {
	const pgError = getPgError(error)

	if (pgError) {
		// Unique constraint violation (Postgres 23505)
		if (pgError.sqlState === '23505') {
			const constraintName = pgError.constraint ?? 'field'
			const tablePrefix = pgError.table ? `${pgError.table}_` : ''
			const field = constraintName.replace(tablePrefix, '').replace('_key', '')

			throw new ConflictError(resource, {
				field,
				meta: contextData !== undefined ? RemoveUndefinedValueFromObject(contextData) : {},
			})
		}

		// Foreign key constraint violation (Postgres 23503)
		if (pgError.sqlState === '23503') {
			const rawConstraint = pgError.constraint ?? ''
			const fieldMatch = /_([a-zA-Z0-9]+)_fkey/.exec(rawConstraint)
			const field = fieldMatch ? fieldMatch[1] : undefined

			if (pgError.detail?.includes('is still referenced from table')) {
				throw new BusinessRuleError(
					resource,
					`Cannot delete ${resource} because other records depend on it.`,
					{ field },
				)
			}

			throw new NotFoundError(resource, { field })
		}
	}

	throw error
}

export interface PaginationInput {
	page?: number
	limit?: number
	offset?: number
}

export interface PrismaPaginationOutput {
	offset: number
	limit: number
}

export function buildPrismaPagination(
	pagination?: PaginationInput,
	defaultLimit = 20,
	maxLimit = 100,
): PrismaPaginationOutput {
	if (!pagination) return { offset: 0, limit: defaultLimit }

	const limit = Math.min(pagination.limit ?? defaultLimit, maxLimit)
	const offset = pagination.offset ?? Math.max(0, (pagination.page ?? 0) * limit)

	return { offset, limit }
}
