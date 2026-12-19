import {pool} from '@/lib/db'
import crypto from 'crypto';


export async function POST(req:Request){
    const servedBy = process.env.INSTANCE ?? 'unknown';
    const {url}=await req.json();
    const code=crypto.randomBytes(5).toString('base64url');
    const request = await pool.query('INSERT INTO links (code,url) VALUES ($1,$2);',[code,url]);
    if (!request){
        return Response.json(
            {error:"User not found"},
            {
                status:404,
                headers:{
                    'X-Served-By': servedBy
                }
            }
        )
    }
    return Response.json(
        {code},
        {
            status:200,
            headers:{
                'X-Served-By': servedBy
            }
        }
    )
}