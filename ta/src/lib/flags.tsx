// Country flags: the flag image beside a country name or a dialing code (+961), wherever one is picked or shown
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { WORLD } from "./world";

// each country in WORLD → its two-letter code (the flag's file name)
export const ISO: Record<string, string> = {"Afghanistan":"AF","Albania":"AL","Algeria":"DZ","American Samoa":"AS","Andorra":"AD","Angola":"AO","Anguilla":"AI","Antigua and Barbuda":"AG","Argentina":"AR","Armenia":"AM","Aruba":"AW","Australia":"AU","Austria":"AT","Azerbaijan":"AZ","Bahamas":"BS","Bahrain":"BH","Bangladesh":"BD","Barbados":"BB","Belarus":"BY","Belgium":"BE","Belize":"BZ","Benin":"BJ","Bermuda":"BM","Bhutan":"BT","Bolivia":"BO","Bosnia and Herzegovina":"BA","Botswana":"BW","Brazil":"BR","British Indian Ocean Territory":"IO","British Virgin Islands":"VG","Brunei":"BN","Bulgaria":"BG","Burkina Faso":"BF","Burundi":"BI","Cambodia":"KH","Cameroon":"CM","Canada":"CA","Cape Verde":"CV","Cayman Islands":"KY","Central African Republic":"CF","Chad":"TD","Chile":"CL","China":"CN","Christmas Island":"CX","Cocos (Keeling) Islands":"CC","Colombia":"CO","Comoros":"KM","Congo":"CG","Cook Islands":"CK","Costa Rica":"CR","Croatia":"HR","Cuba":"CU","Curaçao":"CW","Cyprus":"CY","Czechia":"CZ","Denmark":"DK","Djibouti":"DJ","Dominica":"DM","Dominican Republic":"DO","Ecuador":"EC","Egypt":"EG","El Salvador":"SV","Equatorial Guinea":"GQ","Eritrea":"ER","Estonia":"EE","Eswatini":"SZ","Ethiopia":"ET","Falkland Islands":"FK","Faroe Islands":"FO","Fiji":"FJ","Finland":"FI","France":"FR","French Guiana":"GF","French Polynesia":"PF","Gabon":"GA","Gambia":"GM","Georgia":"GE","Germany":"DE","Ghana":"GH","Gibraltar":"GI","Greece":"GR","Greenland":"GL","Grenada":"GD","Guadeloupe":"GP","Guam":"GU","Guatemala":"GT","Guernsey":"GG","Guinea":"GN","Guinea-Bissau":"GW","Guyana":"GY","Haiti":"HT","Honduras":"HN","Hong Kong":"HK","Hungary":"HU","Iceland":"IS","India":"IN","Indonesia":"ID","Iran":"IR","Iraq":"IQ","Ireland":"IE","Isle of Man":"IM","Israel":"IL","Italy":"IT","Ivory Coast":"CI","Jamaica":"JM","Japan":"JP","Jersey":"JE","Jordan":"JO","Kazakhstan":"KZ","Kenya":"KE","Kiribati":"KI","Kosovo":"XK","Kuwait":"KW","Kyrgyzstan":"KG","Laos":"LA","Latvia":"LV","Lebanon":"LB","Lesotho":"LS","Liberia":"LR","Libya":"LY","Liechtenstein":"LI","Lithuania":"LT","Luxembourg":"LU","Madagascar":"MG","Malawi":"MW","Malaysia":"MY","Maldives":"MV","Mali":"ML","Malta":"MT","Marshall Islands":"MH","Martinique":"MQ","Mauritania":"MR","Mauritius":"MU","Mayotte":"YT","Mexico":"MX","Micronesia":"FM","Moldova":"MD","Monaco":"MC","Mongolia":"MN","Montenegro":"ME","Montserrat":"MS","Morocco":"MA","Mozambique":"MZ","Myanmar":"MM","Namibia":"NA","Nauru":"NR","Nepal":"NP","Netherlands":"NL","New Caledonia":"NC","New Zealand":"NZ","Nicaragua":"NI","Niger":"NE","Nigeria":"NG","Niue":"NU","Norfolk Island":"NF","North Korea":"KP","North Macedonia":"MK","Northern Mariana Islands":"MP","Norway":"NO","Oman":"OM","Pakistan":"PK","Palau":"PW","Palestine":"PS","Panama":"PA","Papua New Guinea":"PG","Paraguay":"PY","Peru":"PE","Philippines":"PH","Poland":"PL","Portugal":"PT","Puerto Rico":"PR","Qatar":"QA","Romania":"RO","Russia":"RU","Rwanda":"RW","Réunion":"RE","Saint Barthélemy":"BL","Saint Helena, Ascension and Tristan da Cunha":"SH","Saint Kitts and Nevis":"KN","Saint Lucia":"LC","Saint Martin":"MF","Saint Pierre and Miquelon":"PM","Saint Vincent and the Grenadines":"VC","Samoa":"WS","San Marino":"SM","Saudi Arabia":"SA","Senegal":"SN","Serbia":"RS","Seychelles":"SC","Sierra Leone":"SL","Singapore":"SG","Sint Maarten":"SX","Slovakia":"SK","Slovenia":"SI","Solomon Islands":"SB","Somalia":"SO","South Africa":"ZA","South Korea":"KR","South Sudan":"SS","Spain":"ES","Sri Lanka":"LK","Sudan":"SD","Suriname":"SR","Svalbard and Jan Mayen":"SJ","Sweden":"SE","Switzerland":"CH","Syria":"SY","São Tomé and Príncipe":"ST","Taiwan":"TW","Tajikistan":"TJ","Tanzania":"TZ","Thailand":"TH","Timor-Leste":"TL","Togo":"TG","Tokelau":"TK","Tonga":"TO","Trinidad and Tobago":"TT","Tunisia":"TN","Turkey":"TR","Turkmenistan":"TM","Turks and Caicos Islands":"TC","Tuvalu":"TV","Uganda":"UG","Ukraine":"UA","United Arab Emirates":"AE","United Kingdom":"GB","United States":"US","Uruguay":"UY","Uzbekistan":"UZ","Vanuatu":"VU","Vatican City":"VA","Venezuela":"VE","Vietnam":"VN","Wallis and Futuna":"WF","Western Sahara":"EH","Yemen":"YE","Zambia":"ZM","Zimbabwe":"ZW","Åland Islands":"AX","Caribbean Netherlands":"BQ","DR Congo":"CD","Macau":"MO","United States Virgin Islands":"VI"};
// a dialing code several countries share goes to the main one
const DIAL_MAIN: Record<string, string> = { "+1": "US", "+7": "RU", "+44": "GB", "+61": "AU", "+39": "IT", "+47": "NO", "+212": "MA", "+262": "RE", "+290": "SH", "+358": "FI", "+590": "GP", "+599": "CW" };
export const isoOf = (country?: string | null) => ISO[String(country || "")] || "";
export const isoOfDial = (dial?: string | null) => { const d = String(dial || "").trim(); if (!d) return ""; return DIAL_MAIN[d] || isoOf(WORLD.find(r => r[1] === d)?.[0]); };
/** the country of a full phone number (+96170123456 → LB) */
export const isoOfPhone = (phone?: string | null) => { const p = String(phone || "").replace(/[^\d+]/g, ""); if (!p.startsWith("+")) return "";
  const d = [...new Set([...Object.keys(DIAL_MAIN), ...WORLD.map(r => r[1])])].filter(Boolean).sort((a, b) => b.length - a.length).find(x => p.startsWith(x)); return d ? isoOfDial(d) : ""; };

/** a small flag picture (20×15); nothing when the country isn't known */
export function Flag({ iso, className }: { iso: string; className?: string }) {
  if (!iso) return null;
  const k = iso.toLowerCase();
  return <img src={`https://flagcdn.com/w40/${k}.png`} srcSet={`https://flagcdn.com/w80/${k}.png 2x`} alt="" width={20} height={15} loading="lazy"
    onError={e => { (e.currentTarget as HTMLImageElement).style.display = "none"; }}
    className={"inline-block h-[15px] w-5 shrink-0 rounded-[2px] object-cover ring-1 ring-black/10 " + (className || "")} />;
}
/** a dropdown (country or dialing code) with the picked one's flag drawn inside it, on the left */
export function FlagPick({ iso, className, children }: { iso: string; className?: string; children: ReactNode }) {
  return <span className={"relative block " + (className || "") + (iso ? " [&>select]:!ps-10" : "")}>
    {iso ? <Flag iso={iso} className="pointer-events-none absolute start-3 top-1/2 z-10 -translate-y-1/2" /> : null}{children}</span>;
}

/** a dialing-code picker whose list shows every country with its flag (the usual ones first, then all the others A–Z), with a search box;
 *  put it right after a form label and the label sits inside the box like the other fields */
export function DialPick({ value, onChange, top = [], disabled, className }: { value: string; onChange: (dial: string) => void; top?: [string, string][]; disabled?: boolean; className?: string }) {
  const [open, setOpen] = useState(false), [q, setQ] = useState(""), [name, setName] = useState(""), box = useRef<HTMLDivElement>(null);
  const rows = useMemo(() => { const seen = new Set<string>(), out: { dial: string; name: string; iso: string }[] = [];
    const add = (dial: string, nm: string, iso: string) => { const k = dial + "|" + nm; if (!dial || seen.has(k)) return; seen.add(k); out.push({ dial, name: nm, iso }); };
    top.forEach(([d, nm]) => add(d, nm, isoOfDial(d))); [...WORLD].sort((a, b) => a[0].localeCompare(b[0])).forEach(r => add(r[1], r[0], isoOf(r[0]))); return out; }, [top]);
  const cur = rows.find(r => r.dial === value && (!name || r.name === name)) || rows.find(r => r.dial === value);
  const l = q.trim().toLowerCase(), shown = l ? rows.filter(r => r.name.toLowerCase().includes(l) || r.dial.includes(l.replace(/^(?!\+)/, "+")) || r.dial.includes(l)) : rows;
  useEffect(() => { if (!open) return; const h = (e: PointerEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener("pointerdown", h); return () => document.removeEventListener("pointerdown", h); }, [open]);
  return <>
    <button type="button" aria-haspopup="dialog" aria-expanded={open} disabled={disabled} onClick={() => { setOpen(o => !o); setQ(""); }}
      className={"flex h-9 w-full items-center gap-2 rounded-md border border-gray-300 bg-white px-3 text-left text-sm text-gray-900 shadow-xs outline-none disabled:opacity-60 dark:border-gray-800 dark:bg-gray-950 dark:text-gray-50 " + (className || "")}>
      {cur ? <Flag iso={cur.iso} /> : null}<span className="min-w-0 flex-1 truncate">{cur ? cur.dial + " " + cur.name : value || "Choose…"}</span>
      <svg viewBox="0 0 24 24" className="size-4 shrink-0 text-gray-400" fill="none" stroke="currentColor" strokeWidth="2"><path d="m6 9 6 6 6-6" /></svg></button>
    {open ? <div ref={box} className="absolute inset-x-0 top-full z-50 mt-1 overflow-hidden rounded-xl border border-gray-200 bg-white shadow-[0_12px_32px_rgb(16_24_40/0.16)] dark:border-gray-800 dark:bg-gray-950">
      <div className="border-b border-gray-100 p-2 dark:border-gray-800"><input autoFocus value={q} onChange={e => setQ(e.target.value)} placeholder="Search country or code" aria-label="Search country or code"
        className="h-9 w-full rounded-lg border border-gray-200 bg-gray-50 px-3 text-sm outline-none focus:border-blue-500 dark:border-gray-800 dark:bg-gray-900" /></div>
      <div className="max-h-72 overflow-y-auto py-1">{shown.map(r => <button key={r.dial + r.name} type="button" onClick={() => { setName(r.name); onChange(r.dial); setOpen(false); }}
        className={"flex w-full items-center gap-2.5 px-3 py-2 text-left text-sm hover:bg-gray-50 dark:hover:bg-gray-900 " + (cur && cur.dial === r.dial && cur.name === r.name ? "bg-blue-50 font-medium text-blue-700 dark:bg-blue-500/10 dark:text-blue-400" : "text-gray-900 dark:text-gray-50")}>
        <Flag iso={r.iso} /><span className="w-12 shrink-0 tabular-nums">{r.dial}</span><span className="min-w-0 truncate">{r.name}</span></button>)}
        {!shown.length ? <p className="px-3 py-3 text-sm text-gray-500">No country found</p> : null}</div>
    </div> : null}</>;
}
