export  function isValidURL(url:unknown) : url is string {
    if (typeof url !== 'string') return false;

    //check to ensure url not over 2048 characters
    if(url.length>2048)return false;

    //check if url is valid
    let urlObject:URL;
    try{
        urlObject=new URL(url);
    }catch{
        return false;
    }

    console.log(urlObject.username);
    console.log(urlObject.password);
    console.log(urlObject.protocol);

    //check to ensure no credentials in url and protocol is http or https
    if(urlObject.username || urlObject.password || !(['http:','https:'].includes(urlObject.protocol))){
        return false;
    }

    return true;
}