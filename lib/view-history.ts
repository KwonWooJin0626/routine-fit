/** Menu changes live in the browser history, so Back returns to the previous menu. The `view` query is the one email links already use. */
export const VIEW_KEY="rfView";
export const historyView=(state:unknown)=>{const view=state&&typeof state==="object"?(state as Record<string,unknown>)[VIEW_KEY]:undefined;return typeof view==="string"?view:undefined;};
export function viewUrl(href:string,view:string){
  const url=new URL(href);if(view==="today")url.searchParams.delete("view");else url.searchParams.set("view",view);
  return `${url.pathname}${url.search}${url.hash}`;
}
