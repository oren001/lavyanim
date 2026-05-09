import { type Env, jsonResponse } from "../../_shared";
import { pollGeneration } from "../../_leonardo";

export const onRequestGet: PagesFunction<Env, "generationId"> = async (ctx) => {
  const id = ctx.params.generationId as string;
  if (!id) return jsonResponse({ status: "FAILED", reason: "no id" }, { status: 400 });
  const r = await pollGeneration(ctx.env, id);
  return jsonResponse(r);
};
