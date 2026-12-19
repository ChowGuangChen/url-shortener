import {pool} from '@/lib/db'
import crypto from 'crypto';
import {isValidURL} from '@/lib/validate';
import {authenticate,unauthorized} from '@/lib/authenticate';
import {checkRateLimit, tooManyRequest} from '@/lib/ratelimit';
import {corsHeaders} from '@/lib/cors';

const servedBy = process.env.INSTANCE ?? 'unknown';

export async function GET(req: Request){
    const user = await authenticate(req);
    if(!user) return unauthorized(req);

    const{allowed,retryAfter}=await checkRateLimit('api',user.id,60,60);
    if(!allowed)return tooManyRequest(retryAfter);

    const {searchParams}=new URL (req.url);

    const allowedSorts = ['created_at','clicks'];
    const allowedOrders = ['asc','desc'];

    const page = Math.max(Number(searchParams.get('page')) || 1,1);
    const limit = Math.max(Math.min(Number(searchParams.get('limit')) || 10,100),10);
    const sort = allowedSorts.includes(searchParams.get('sort') ?? 'undefined') ? searchParams.get('sort') : 'created_at';
    const order = allowedOrders.includes(searchParams.get('order') ?? 'undefined') ? searchParams.get('order') : 'desc';

    let rows:any;
    let count:any;

    if(user.role==='admin'){
        ({rows}=await pool.query(`SELECT code,url,clicks,created_at,owner_id FROM links ORDER BY ${sort} ${order} LIMIT $1 OFFSET $2;`,[limit,(page-1)*limit]));
        ({count}=(await pool.query("SELECT COUNT(*) AS count FROM links;")).rows[0]);
    }else{
        ({rows}=await pool.query(`SELECT code,url,clicks,created_at FROM links WHERE owner_id = $1 ORDER BY ${sort} ${order} LIMIT $2 OFFSET $3;`,[user.id ,limit ,(page-1)*limit]));
        ({count}=(await pool.query("SELECT COUNT(*) AS count FROM links WHERE owner_id =$1;",[user.id])).rows[0]);
    }

    return Response.json({
        data:rows,
        page:page,
        limit:limit,
        total:Number(count)
    },{
        status:200,
        headers:{
            'X-Served-By': servedBy,
            ...corsHeaders(req)
        }
    })
}


export async function POST(req:Request){
    const user = await authenticate(req);
    if(!user) return unauthorized(req);

    const{allowed,retryAfter}=await checkRateLimit('api',user.id,60,60);
    if(!allowed)return tooManyRequest(retryAfter);

    let body:any;
    try{
        body=await req.json();
    }catch{
        return Response.json(
        {error:"Invalid JSON request"},{
            status:400,
            headers:{
                ...corsHeaders,
                'X-Served-By': servedBy
            }
        })
    }
    
    const {url}=body;
    if(!isValidURL(url))return Response.json(
        {error:"Invalid URL format"},{
            status:400,
            headers:{
                ...corsHeaders,
                'X-Served-By': servedBy
            }
        }
    )
    const code=crypto.randomBytes(5).toString('base64url');
    let result : any = null;
    try{
        result = await pool.query('INSERT INTO links (code,url,owner_id) VALUES ($1,$2,$3) RETURNING code, url, clicks, created_at;',[code,url,user.id]);
    }catch{
        return Response.json(
            {error:"Failed to insert row into server"},
            {
                status:500,
                headers:{
                ...corsHeaders,
                    'X-Served-By': servedBy
                }
            }
        )
    }

    return Response.json(
        result.rows[0],{
            status:201,
            headers:{
                ...corsHeaders,
                'X-Served-By': servedBy,
                Location: `/api/v1/links/${result.rows[0].code}`
            }
        }
    )
}

export async function OPTIONS(req:Request){
    return new Response(null,{
        status:204,
        headers:corsHeaders(req)
    })
}