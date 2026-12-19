import {invalidateLink, writeThroughLink} from '@/lib/redis';
import {pool} from '@/lib/db';
import {isValidURL} from '@/lib/validate';
import {authenticate, unauthorized, canManage, forbidden, notFound} from '@/lib/authenticate';
import {checkRateLimit,tooManyRequest} from '@/lib/ratelimit';
import {corsHeaders} from '@/lib/cors';

const servedBy=process.env.INSTANCE ?? 'unknown';

export async function GET(req: Request, { params }: { params: Promise<{ code: string }> }){
    const user = await authenticate(req);
    if(!user) return unauthorized(req);

    const{allowed,retryAfter}=await checkRateLimit('api',user.id,60,60);
    if(!allowed)return tooManyRequest(retryAfter);

    const {code}=await params;

    const {rows}=await pool.query('SELECT * FROM links WHERE code=$1;',[code]);

    if (!rows.length)return notFound(servedBy);

    if(!canManage(user,rows[0].owner_id)) return forbidden(servedBy);

    return Response.json(rows[0],{
        status:200,
        headers:{
            ...corsHeaders,
            'X-Served-By': servedBy
        }
    })
}

export async function PATCH(req: Request, { params }: { params: Promise<{ code: string }> }){
    const user = await authenticate(req);
    if(!user) return unauthorized(req);

    const{allowed,retryAfter}=await checkRateLimit('api',user.id,60,60);
    if(!allowed)return tooManyRequest(retryAfter);

    const {code}=await params;

    const req_owner_id=await pool.query('SELECT owner_id FROM links WHERE code=$1;',[code]);
    const owner_id=req_owner_id.rows[0]?.owner_id;

    if(!owner_id) return notFound(servedBy);

    if(!canManage(user,owner_id)) return forbidden(servedBy);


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

    const {rows}=await pool.query('UPDATE links SET url = $1 WHERE code=$2 RETURNING code, url, clicks, created_at;',[url,code]);

    if (!rows.length)return notFound(servedBy);

    await writeThroughLink(code,url);

    return Response.json(rows[0],{
        status:200,
        headers:{
                ...corsHeaders,
            'X-Served-By': servedBy
        }
    })
} 

export async function DELETE(req: Request, { params }: { params: Promise<{ code: string }> }){
    const user = await authenticate(req);
    if(!user) return unauthorized(req);

    const{allowed,retryAfter}=await checkRateLimit('api',user.id,60,60);
    if(!allowed)return tooManyRequest(retryAfter);

    const {code}=await params;

    const req_owner_id=await pool.query('SELECT owner_id FROM links WHERE code=$1;',[code]);
    const owner_id=req_owner_id.rows[0]?.owner_id;

    if(!owner_id) return notFound(servedBy);

    if(!canManage(user,owner_id)) return forbidden(servedBy);

    const {rowCount}=await pool.query('DELETE FROM links WHERE code=$1;',[code]);

    if (!rowCount)return notFound(servedBy);

    await invalidateLink(code);

    return new Response(null,{
        status:204,
        headers:{
            ...corsHeaders,
            'X-Served-By': servedBy
        }
    })
} 