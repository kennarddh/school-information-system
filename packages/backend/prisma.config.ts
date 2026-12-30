import { defineConfig } from '@prisma/orm-postgres/config'
import 'dotenv/config'
import { definePrismaConfig } from 'prisma/config'

if (!process.env.DATABASE_URL) throw new Error('No database url in env.')

export default definePrismaConfig({
	orm: defineConfig({
		contract: './src/prisma/contract.prisma',
		db: {
			connection: process.env.DATABASE_URL,
		},
	}),
})
