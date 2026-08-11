import {session} from "@/lib/auth";import {redirect} from "next/navigation";export default async function Home(){redirect((await session())?"/erp":"/login");}
