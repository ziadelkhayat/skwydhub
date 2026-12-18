// One modifier option (Catalog → Modifiers → a modifier → an option): its cost against its price, its ingredients (taken
// off stock when it's picked), allergens, nutritional values and tags, as the old option page had them.
import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { RiArrowLeftLine } from "@remixicon/react";
import { put, softDelete, useCol } from "@/lib/db";
import { Button } from "@/portal/dashboard/src/components/Button";
import { Card } from "@/portal/dashboard/src/components/Card";
import { EditDrawer } from "../ui/EditDrawer";
import { Allergens, Nutrition, Tags } from "../ui/Extras";
import { Err, Ingredients, None } from "../ui/Sections";
import { money } from "../lib";
import { live, optionFields, skuTaken } from "../catalog-lib";

export default function Option() {
  const { id = "" } = useParams(), nav = useNavigate();
  const options = useCol("modifier_options"), mods = useCol("modifiers") || [], inv = useCol("inv_items") || [], groups = useCol("tax_groups") || [];
  const [edit, setEdit] = useState(false), [err, setErr] = useState("");
  if (!options) return <p className="text-sm text-gray-500">Loading…</p>;
  const o = options.find(x => x.id === id);
  if (!o) return <div className="py-10"><None t="This option wasn't found." /><div className="mt-4 text-center"><Button variant="secondary" onClick={() => { void nav("/catalog/modifiers"); }}>Back to modifiers</Button></div></div>;
  const m = mods.find(x => x.id === o.modifierId), back = m ? "/catalog/modifiers/" + m.id : "/catalog/modifiers";
  const save = async (data: Record<string, any>) => { setErr(""); try { await put("modifier_options", o.id, data); } catch (e: any) { setErr(e?.message || "Couldn't save."); } };
  const fixed = o.costingMethod === "fixed";
  const cost = fixed ? +o.cost || 0 : (o.ingredients || []).reduce((a: number, g: any) => { const it = inv.find(x => x.id === g.itemId); return a + (it ? (+g.qty || 0) / (+it.factor || 1) * (+it.cost || 0) : 0); }, 0);
  const price = +o.price || 0;
  return (
    <>
      <Link to={back} className="inline-flex items-center gap-1 text-sm text-gray-500 hover:text-gray-900 dark:hover:text-gray-50"><RiArrowLeftLine className="size-4" aria-hidden="true" />{m ? String(m.name) : "Modifiers"}</Link>
      <div className="mt-3 flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-lg font-semibold text-gray-900 sm:text-xl dark:text-gray-50">{o.name}</h1>
          <p className="mt-1 text-sm text-gray-500">Option of {m ? String(m.name) : "a deleted modifier"}{o.sku ? ` · ${o.sku}` : ""}</p>
        </div>
        <Button variant="secondary" onClick={() => { setEdit(true); }}>Edit details</Button>
      </div>
      <dl className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-3">
        {([[fixed ? "Fixed cost" : "Ingredients cost", money(cost)], ["Price", price ? money(price) : "Free"], ["Cost of price", price ? (cost / price * 100).toFixed(1) + "%" : "—"]] as [string, string][]).map(([a, b]) => (
          <Card key={a}><dt className="text-sm text-gray-500">{a}</dt><dd className="mt-1 text-2xl font-semibold text-gray-900 tabular-nums dark:text-gray-50">{b}</dd></Card>))}
      </dl>
      <Err t={err} />
      <div className="mt-12 space-y-12">
        <Ingredients p={o} inv={inv} save={save} what="option" />
        <Allergens col="modifier_options" rec={o} />
        <Nutrition col="modifier_options" rec={o} />
        <Tags type="option" rec={o} />
      </div>
      <EditDrawer col="modifier_options" row={edit ? o : null} title="Option" fields={optionFields(groups)} onClose={() => setEdit(false)}
        check={(d, oid) => {
          if (d.costingMethod === "fixed" && d.cost == null) return "Enter the fixed cost.";
          if (options.some(x => live(x) && x.id !== oid && x.modifierId === o.modifierId && String(x.name).toLowerCase() === String(d.name).trim().toLowerCase())) return "This modifier already has an option with this name.";
          return skuTaken(options, d.sku, oid);
        }}
        onDelete={async r => { await softDelete("modifier_options", r.id); void nav(back); }} />
    </>
  );
}
