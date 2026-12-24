import { GridGetRowsParams } from '@mui/x-data-grid'

import { SortOrder } from '@school-information-system/common'

const sortOrderMap: Record<'asc' | 'desc', SortOrder> = {
	asc: SortOrder.Ascending,
	desc: SortOrder.Descending,
}

// eslint-disable-next-line @typescript-eslint/no-unnecessary-type-parameters
const TransformGridGetRowsParams = <T>(params: GridGetRowsParams) => {
	const sort = params.sortModel[0]?.sort

	return {
		pagination: {
			page: params.paginationModel?.page ?? 0,
			limit: params.paginationModel?.pageSize ?? 100,
		},
		sort: {
			...(params.sortModel[0]?.field ? { field: params.sortModel[0].field as T } : {}),
			...(sort ? { order: sortOrderMap[sort] } : {}),
		},
	}
}

export default TransformGridGetRowsParams
