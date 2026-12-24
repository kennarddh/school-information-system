import { defineConfig, prisma7Schema } from '@prisma/orm-postgres/config'
import 'dotenv/config'
import { definePrismaConfig } from 'prisma/config'

export default definePrismaConfig({
	orm: defineConfig({
		contract: prisma7Schema('./prisma/schema.prisma'),
		output: './src/prisma',
		db: {
			connection: process.env['DATABASE_URL'],
		},
	}),
})
