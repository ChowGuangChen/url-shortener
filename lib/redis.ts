import {createClient} from 'redis';

export const redisClient = createClient({
    url:process.env.REDIS_URL,
    disableOfflineQueue: true,
});
redisClient.on('error',(err)=>console.error('Redis error',err))
redisClient.connect();

export async function invalidateLink(code:string){
    try{
        await redisClient.del(`link:${code}`)
    }catch(err){
        console.error("Failed to write redis cache",err);
    }
}

export async function writeThroughLink(code:string,url:string){
    try{
        await redisClient.set(`link:${code}`,url,{EX:60});
    }catch(err){
        console.error("Failed to write redis cache",err);
    }
}