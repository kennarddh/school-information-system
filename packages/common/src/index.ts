export enum SortOrder {
	Ascending = 'asc',
	Descending = 'desc',
}

export enum ApiErrorResource {
	Endpoint = 'Endpoint',
	RateLimit = 'RateLimit',
	RefreshToken = 'RefreshToken',
	AccessToken = 'AccessToken',
	User = 'User',
	UserSession = 'UserSession',
	Username = 'Username',
}

export enum ApiErrorKind {
	NotFound = 'NotFound',
	Unauthorized = 'Unauthorized',
	Invalid = 'Invalid',
	Inactive = 'Inactive',
	Disabled = 'Disabled',
	Exceeded = 'Exceeded',
	Expired = 'Expired',
	Taken = 'Taken',
	CannotBeArray = 'CannotBeArray',
	InternalServerError = 'InternalServerError',
	Processed = 'Processed',
	Unavailable = 'Unavailable',
}

export interface ApiOtherError {
	resource: ApiErrorResource | null
	kind: ApiErrorKind
	field?: string
	meta?: Record<string, string | number>
}

export enum UserSessionSortField {
	CreatedAt = 'createdAt',
	LastRefreshAt = 'lastRefreshAt',
	ExpireAt = 'expireAt',
}

export enum UserSortField {
	Name = 'name',
	CreatedAt = 'createdAt',
}
