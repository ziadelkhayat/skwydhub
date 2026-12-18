// One modifier option (Catalog → Modifiers → a modifier → an option): its cost against its price, its ingredients (taken
// off stock when it's picked), allergens, nutritional values and tags, as the old option page had them.
import { RecordHead, RecordTabs } from "../ui/Record";
import { useState } from "react";
import { useNavigate, useParams } from "react-router";
import { put, softDelete, useCol } from "@/lib/db";
import { Button } from "@/portal/dashboard/src/components/Button";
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
      <RecordHead back={back} backLabel={m ? String(m.name) : "Modifiers"} image={o.imageUrl} noImage={!o.imageUrl} title={o.name} deleted={o.deleted}
        sub={"Option of " + (m ? String(m.name) : "a deleted modifier") + (o.sku ? " · " + o.sku : "")}
        onEdit={() => setEdit(true)}
        stats={[["Price", price ? money(price) : "Free"], [fixed ? "Fixed cost" : "Cost", money(cost)], ["Cost %", price ? (cost / price * 100).toFixed(1) + "%" : "—"]]} />
      <Err t={err} />
      <RecordTabs tabs={[
        { key: "ingredients", label: "Ingredients", n: (o.ingredients || []).length, node: <Ingredients p={o} inv={inv} save={save} what="option" /> },
        { key: "allergens", label: "Allergens", n: (o.allergens || []).length, node: <Allergens col="modifier_options" rec={o} /> },
        { key: "nutrition", label: "Nutritional values", node: <Nutrition col="modifier_options" rec={o} /> },
        { key: "tags", label: "Tags", node: <Tags type="option" rec={o} /> },
      ]} />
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
