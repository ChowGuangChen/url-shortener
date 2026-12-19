import crypto from 'crypto';
import {pool} from '@/lib/db';
import {checkRateLimit, tooManyRequest} from '@/lib/ratelimit';
import {corsHeaders} from '@/lib/cors';

export type AuthUser = {
    id: string,
    name: string,
    role: 'admin' | 'user'
};

export async function authenticate(req:Request):Promise< AuthUser | null>{
    const key=req.headers.get('authorization');
    if(!key || key.slice(0,7)!=='Bearer ') return null;

    const hash=crypto.createHash('sha256').update(key.slice(7)).digest('hex');
    const {rows}=await pool.query('SELECT b.id, b.name AS name, b.role AS role FROM api_keys a JOIN users b ON b.id = a.user_id WHERE a.key_hash=$1 AND a.revoked_at IS NULL;',[hash]);

    return rows[0] ?? null; 
}

export function canManage(user:AuthUser , owner_id:string){
    return (user.role==='admin' || user.id === owner_id);
}

export function unauthorized(req:Request){
    return Response.json(
        {error:'Missing or invalid API key'},{
            status:401,
            headers:{
                ...corsHeaders(req),
                'WWW-Authenticate': 'Bearer' 
            }
        }
    )
}

export function notFound(servedBy:string){
    return Response.json(
        {error:'Link not found'},{
            status:404,
            headers:{
                ...corsHeaders,
                'X-Served-By': servedBy 
            }
        }
    )
}

export function forbidden(servedBy:string){
    return Response.json(
        {error:"Unauthorized action"},{
            status:403,
            headers:{
                ...corsHeaders,
                'X-Served-By': servedBy
            }
        }
    )
}

