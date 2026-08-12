"use client";
import {Printer} from "lucide-react";
export function PrintLabels(){return <button className="primary" onClick={()=>window.print()}><Printer/>Print labels</button>}
