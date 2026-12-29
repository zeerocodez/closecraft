// Premium dashboard logic: one dominant next action, whose move it is,
// scoreboard rows always carrying denominators. Pure + testable.
export type DashboardRole='client'|'setter'|'admin'|'dss'|'provider';
export interface NextAction{label:string;href:string;whoseMove:string;why:string}
export function pickNextAction(role:DashboardRole,c:{overdue?:number;hot?:number;unread?:number;pending?:number;lessons?:number;applications?:number}):NextAction{
 if((c.overdue??0)>0)return{label:`Clear ${c.overdue} overdue follow-up${c.overdue===1?'':'s'}`,href:'/today',whoseMove:'Your move',why:'Oldest promise first — speed protects trust.'};
 if((c.hot??0)>0)return{label:`Work ${c.hot} hot enquir${c.hot===1?'y':'ies'}`,href:'/inbox',whoseMove:'Your move',why:'High intent cools fast. Respond, qualify, book.'};
 if((c.unread??0)>0)return{label:`Answer ${c.unread} waiting conversation${c.unread===1?'':'s'}`,href:'/inbox',whoseMove:'Your move',why:'Every enquiry deserves a fast, human reply.'};
 if((c.applications??0)>0)return{label:`Review ${c.applications} application${c.applications===1?'':'s'}`,href:'/admin',whoseMove:'Your move',why:'Vet carefully — quality is the product.'};
 if((c.pending??0)>0)return{label:`Approve ${c.pending} pending item${c.pending===1?'':'s'}`,href:'/dashboard',whoseMove:'Your move',why:'Nothing sends or spends without approval.'};
 if(role==='dss')return{label:(c.lessons??0)>0?'Continue your next lesson':'Start your next lesson',href:'/dss/dashboard',whoseMove:'Your move',why:'Teach first, then guided practice, then assessed drill.'};
 if(role==='provider')return{label:'Check your assigned work',href:'/operator',whoseMove:'Your move',why:'Clear queue, clear deadlines, clear pay.'};
 if(role==='admin')return{label:'Review platform health',href:'/admin/grants',whoseMove:'Your move',why:'Honest metrics, denominators shown, no invented traction.'};
 return{label:'Review your scoreboard',href:'/dashboard/analytics',whoseMove:'CloseCraft is working',why:'All clear right now — check booked calls and revenue.'};
}
export interface ScoreRow{label:string;value:number;denominator:number;href?:string}
export function scoreboardRows(rows:ScoreRow[]){return rows.map(r=>({...r,rate:r.denominator>0?Math.round((r.value/r.denominator)*100):null,display:r.denominator>0?`${r.value} of ${r.denominator}`:`${r.value}`}));}
// Grants honesty: unknown stays unknown, demo labelled, zero is zero.
export function grantMetric(label:string,value:number|null,source:string){return{label,value,display:value===null?'Not yet measured':String(value),source,demo:false};}
export const DEMO_LABEL='Demo data — not real traction';
