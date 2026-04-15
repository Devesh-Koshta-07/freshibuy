declare module "next-auth"{
    interface User{
        id:string,
        name:string,
        email:string,
        role:string,
        username?:string,
        authProvider?:string
    }
}
export{}