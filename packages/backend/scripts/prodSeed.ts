import argon2 from 'argon2'

import postgres from '@prisma/orm-postgres/runtime'
import { contractFromJson } from '@prisma/orm-postgres/static'
import 'dotenv/config'
import fs from 'fs/promises'

import type { Contract } from '../src/prisma/contract'
import contractJson from '../src/prisma/contract.json' with { type: 'json' }

const databaseUrl = process.env.DATABASE_URL

if (!databaseUrl) {
	throw new Error('DATABASE_URL is not set.')
}

const db = postgres({
	contract: contractFromJson<Contract>(contractJson),
	url: databaseUrl,
})

const main = async () => {
	const { total } = await db.orm.public.User.aggregate(agg => ({ total: agg.count() }))

	if (total > 0) return

	let passwordHashSecret: string | undefined

	if (process.env.PASSWORD_HASH_SECRET_FILE) {
		// eslint-disable-next-line security/detect-non-literal-fs-filename
		passwordHashSecret = await fs.readFile(process.env.PASSWORD_HASH_SECRET_FILE, 'utf-8')
	} else {
		passwordHashSecret = process.env.PASSWORD_HASH_SECRET
	}

	if (!passwordHashSecret) {
		throw new Error('PASSWORD_HASH_SECRET is not set.')
	}

	const password = await argon2.hash('password', {
		hashLength: 64,
		secret: Buffer.from(passwordHashSecret.trim()),
	})

	await db.orm.public.User.create({
		name: 'Admin',
		username: 'admin',
		password,
	})
}

try {
	await main()
} catch (error) {
	console.error(error)
	process.exitCode = 1
} finally {
	await db.close()
}
