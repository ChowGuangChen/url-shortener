const ALLOWED_ORIGINS : string[]=[
    'http://localhost:3001'
]

export function corsDefault(origin:string){
    return {
        'Vary':'Origin',
        'Access-Control-Allow-Origin': origin,
        'Access-Control-Allow-Methods': 'GET, POST, PATCH, DELETE, OPTIONS',
        'Access-Control-Allow-Headers': 'Authorization, Content-Type',
        'Access-Control-Max-Age': '600'
    }
}

export function corsHeaders(req:Request):{
    'Vary':string,
    'Access-Control-Allow-Origin': string,
    'Access-Control-Allow-Methods': string,
    'Access-Control-Allow-Headers': string,
    'Access-Control-Max-Age': string
}| {'Vary':string} {
    const origin=req.headers.get('origin');
    if(!origin || !ALLOWED_ORIGINS.includes(origin)) return {'Vary':'Origin'};

    return corsDefault(origin);
}