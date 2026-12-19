import pg from 'pg';
import crypto from 'crypto';

const pool = new pg.Pool({connectionString:process.env.DATABASE_URL});

const [name,role ='user'] = process.argv.slice(2);

const {rows}=await pool.query('INSERT INTO users(name,role) VALUES ($1,$2) RETURNING id;',[name,role]);
const id=rows[0].id;

const key='sk_'+ crypto.randomBytes(24).toString('base64url');
const hash=crypto.createHash('sha256').update(key).digest('hex');
const req=await pool.query('INSERT INTO api_keys(user_id,key_hash,key_prefix) VALUES($1,$2,$3);',[id,hash,key.slice(0,7)]);
console.log(key);

await pool.end();
