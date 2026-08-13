"use client";
import {createContext,useContext,useMemo} from "react";

type CurrencyValue={currency:string;symbol:string;format:(cents:number)=>string};
const CurrencyContext=createContext<CurrencyValue|null>(null);

export function CurrencyProvider({currency,children}:{currency:string;children:React.ReactNode}){
  const value=useMemo(()=>{
    const formatter=new Intl.NumberFormat(undefined,{style:"currency",currency});
    const symbol=formatter.formatToParts(0).find(part=>part.type==="currency")?.value??currency;
    return {currency,symbol,format:(cents:number)=>formatter.format(cents/100)};
  },[currency]);
  return <CurrencyContext.Provider value={value}>{children}</CurrencyContext.Provider>;
}

export function useCurrency(){const value=useContext(CurrencyContext);if(!value)throw new Error("CurrencyProvider is required");return value;}
