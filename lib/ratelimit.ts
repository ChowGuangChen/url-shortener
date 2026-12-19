import {redisClient} from '@/lib/redis';
import {corsHeaders} from '@/lib/cors';

export async function checkRateLimit(scope: string, id:string, limit: number, windowSeconds: number){
    const now=Math.floor(Date.now()/1000);
    const windowNumber=Math.floor(now / windowSeconds);
    const retryAfter=windowSeconds-(now % windowSeconds);
    
    const key=`ratelimit:${scope}:${id}:${windowNumber}`;
    let usage:number;

    try{    
        usage=await redisClient.incr(key);
        if (usage===1) await redisClient.expire(key,60);
    }catch(err){
        console.error("Failed to write redis Cache",err);
        return {allowed:true, remaining:limit, retryAfter:retryAfter};
    }

    const remaining=limit-usage;
    const allowed=usage<= limit;

    return {allowed, remaining, retryAfter};
}

export function tooManyRequest(retryAfter:number){
    return Response.json({
       error:`Too many requests. Retry after ${retryAfter} seconds.`
    },{
        status:429,
        headers:{
            ...corsHeaders,
            'Retry-After': String(retryAfter)
        } 
    })
}