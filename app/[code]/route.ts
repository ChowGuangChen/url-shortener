import {pool} from '@/lib/db';
import {redisClient} from '@/lib/redis';

const TTL=60;
const servedBy=process.env.INSTANCE ?? 'unknown';

export async function GET(req: Request, { params }: { params: Promise<{ code: string }> }){
    const {code}=await params;
    let cacheStatus: 'MISS' | 'BYPASS' | 'HIT' = "MISS";
    let location : string | null =null;


    try{
        location=await redisClient.get(`link:${code}`);  
        if(location){
            cacheStatus="HIT"
            return new Response(null,{
                status:302,
                headers:{
                    Location:location,
                    'X-Served-By': servedBy,
                    'X-Cache': cacheStatus
                }
            })
        }  
    }catch(err){
        console.error("Failed to retrieve cache from Redis",err)
        cacheStatus="BYPASS";
    }


    const {rows}=await pool.query('SELECT url FROM links WHERE code=$1;',[code]);
    location=rows[0]?.url;
    
    // simulate slow server
    await new Promise(resolve => setTimeout(resolve,Number(process.env.DELAY_MS ?? 0)));

    if (!location)return Response.json(
        {error:"URL not found"},{
            status:404,
            headers:{
                'X-Served-By': servedBy,
                'X-Cache': cacheStatus
            }
        }
    )

    if(cacheStatus==="MISS"){
        try{
            await redisClient.set(`link:${code}`,location,{EX:TTL});
        }catch(err){
            console.error("Failed to write Redis cache",err);
        }
    } 
    
    return new Response(null,{
        status:302,
        headers:{
            Location:location,
            'X-Served-By': servedBy,
            'X-Cache': cacheStatus
        }
    })
}