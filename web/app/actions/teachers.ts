"use server";
import { withoutStock } from "@/lib/picture-check.ts";
import { redirect } from "next/navigation";
import { admin } from "@/lib/supabase/server";
import { moderatorEmails, requireHost, requireViewer } from "@/lib/auth";
import { notify } from "@/lib/emails";
import { hostDid, teacherDid } from "@/lib/record";
import { teacherChanges, type Change } from "@/lib/activity.ts";
import { esc } from "@/lib/format";
import { isId } from "@/lib/saved-cookie.ts";
import { onlyPublic } from "@/lib/teachers";
import { searchTeachers, type TeamTeacher } from "@/lib/team-teachers";
import { newTeacherSlug, readTeacherForm } from "@/lib/teacher-form";
import { say } from "@/lib/say.ts";

type Done = { ok: true; status: TeamTeacher["status"] } | { ok: false; error: string };
const no = (error: string): Done => ({ ok: false, error });

/** Put a teacher on a retreat, or take them off. The host's own teachers show straight away; anyone else is asked first. */
export async function setRetreatTeacher(retreatId: string, teacherId: string, on: boolean): Promise<Done> {
  const v = await requireHost("/host/retreats");
  if (!isId(retreatId) || !isId(teacherId)) return no("Please try again.");
  const db = admin();
  const [{ data: r }, { data: t }] = await Promise.all([
    db.from("retreats").select("id, title, host_id, status").eq("id", retreatId).maybeSingle<{ id: string; title: string; host_id: string; status: string }>(),
    db.from("teachers").select("id, display_name, host_id, user_id, is_sample").eq("id", teacherId).maybeSingle<{ id: string; display_name: string; host_id: string | null; user_id: string | null; is_sample: boolean }>(),
  ]);
  if (!r || r.host_id !== v.host.id || r.status === "archived") return no("That retreat isn’t in your account.");
  if (!t) return no("That teacher page is no longer here.");
  const did = (from: string, to: string) => hostDid(v, { entity: "retreat", id: r.id, action: "team", label: r.title, changes: [{ what: `Teacher: ${t.display_name}`, from, to } satisfies Change], merge: true });
  if (!on) {
    const { data: gone, error } = await db.from("retreat_teachers").delete().eq("retreat_id", r.id).eq("teacher_id", t.id).select("status");
    if (error) return no("Couldn’t save. Please try again.");
    if (gone?.length) await did(gone[0].status === "invited" ? "Invited" : "On the retreat", "");
    return { ok: true, status: null };
  }
  const mine = t.host_id === v.host.id;
  // An invitation sends an email with the host's name and the retreat's title in it, so only hosts we have checked can send one.
  if (!mine && v.host.verification_status !== "verified") return no("You can invite other teachers once our team has checked your host account.");
  if (!mine && (!t.user_id || !(await onlyPublic([t])).length)) return no("That teacher can’t be invited. They need their own account and a public page.");
  const { data: added, error } = await db.from("retreat_teachers").upsert({ retreat_id: r.id, teacher_id: t.id, status: mine ? "accepted" : "invited" }, { onConflict: "retreat_id,teacher_id", ignoreDuplicates: true }).select("status");
  if (error) return no("Couldn’t save. Please try again.");
  if (!mine && added?.length) {
    const { data: to } = await db.from("profiles").select("email").eq("id", t.user_id!).maybeSingle<{ email: string }>();
    if (to) await notify.host(to.email, `${v.host.name} would like to add you to a retreat`, `<p>${esc(v.host.name)} would like to show you as a teacher on <b>${esc(r.title)}</b>. Nothing is shown until you say yes.</p>`, "/host/teachers", "See the invitation");
  }
  if (added?.length) { await did("", mine ? "On the retreat" : "Invited"); return { ok: true, status: mine ? "accepted" : "invited" }; }
  // Already there, from another tab perhaps: say how it stands.
  const { data: now } = await db.from("retreat_teachers").select("status").eq("retreat_id", r.id).eq("teacher_id", t.id).maybeSingle<{ status: "accepted" | "invited" }>();
  return { ok: true, status: now?.status ?? null };
}

export async function findTeachers(q: string): Promise<TeamTeacher[]> {
  const v = await requireHost("/host/retreats");
  return searchTeachers(String(q).slice(0, 200), v.host.id);
}

/** The invited teacher says yes or no. */
export async function answerInvitation(f: FormData) {
  const v = await requireViewer("/host/teachers");
  const retreatId = String(f.get("retreat_id")), teacherId = String(f.get("teacher_id")), yes = f.get("answer") === "yes";
  const db = admin();
  const { data: t } = isId(teacherId) && isId(retreatId) ? await db.from("teachers").select("id, display_name").eq("id", teacherId).eq("user_id", v.id).maybeSingle<{ id: string; display_name: string }>() : { data: null };
  if (!t) redirect("/host/teachers");
  const link = yes ? db.from("retreat_teachers").update({ status: "accepted" }) : db.from("retreat_teachers").delete();
  const { data: changed } = await link.eq("retreat_id", retreatId).eq("teacher_id", t.id).eq("status", "invited").select("retreat_id");
  if (changed?.length) {
    const { data: r } = await db.from("retreats").select("id, title, host_id, host:hosts(profile:profiles!hosts_user_id_fkey(email))").eq("id", retreatId).maybeSingle();
    const to = (r as unknown as { host: { profile: { email: string } | null } } | null)?.host.profile?.email;
    if (r) await teacherDid(v, { entity: "retreat", id: r.id, action: yes ? "join" : "decline", label: r.title, hostId: r.host_id });
    if (r && to) await notify.host(to, `${t.display_name} said ${yes ? "yes" : "no"}`, `<p>${esc(t.display_name)} ${yes ? "is now shown as a teacher on" : "won’t be shown on"} <b>${esc(r.title as string)}</b>.</p>`, `/host/retreats/${retreatId}#step-team`, "Open your retreat");
  }
  redirect(`/host/teachers?saved=${yes ? "yes" : "no"}`);
}

/** Take yourself off someone else's retreat, at any time. */
export async function leaveRetreat(f: FormData) {
  const v = await requireViewer("/host/teachers");
  const retreatId = String(f.get("retreat_id")), teacherId = String(f.get("teacher_id"));
  const db = admin();
  const { data: t } = isId(teacherId) && isId(retreatId) ? await db.from("teachers").select("id").eq("id", teacherId).eq("user_id", v.id).maybeSingle() : { data: null };
  const { data: gone } = t ? await db.from("retreat_teachers").delete().eq("retreat_id", retreatId).eq("teacher_id", t.id).select("retreat:retreats(title, host_id)") : { data: null };
  const r = gone?.[0]?.retreat as unknown as { title: string; host_id: string } | undefined;
  if (r) await teacherDid(v, { entity: "retreat", id: retreatId, action: "leave", label: r.title, hostId: r.host_id });
  redirect("/host/teachers?saved=left");
}

/** A page for another teacher who works with this host. */
export async function saveTeamTeacher(f: FormData) {
  const v = await requireHost("/host/teachers");
  const id = String(f.get("id") ?? ""), db = admin();
  const back = isId(id) ? `/host/teachers?edit=${id}` : "/host/teachers?new=1";
  const { data: old } = isId(id) ? await db.from("teachers").select("*").eq("id", id).eq("host_id", v.host.id).is("user_id", null).maybeSingle<{ id: string; certifications: { name: string }[] | null }>() : { data: null };
  if (isId(id) && !old) redirect("/host/teachers");
  const read = readTeacherForm(f, "", old?.certifications);
  if (!read.ok) redirect(`${back}&error=${say(read.error)}`);
  read.fields = withoutStock(read.fields, old, v.host.is_sample);
  if (f.get("permission") !== "on") redirect(`${back}&error=${say("Please tick the box to say the teacher has agreed to this page.")}`);
  const { data: saved, error } = old
    ? await db.from("teachers").update(read.fields).eq("id", old.id).select("id, slug").single()
    : await db.from("teachers").insert({ ...read.fields, user_id: null, host_id: v.host.id, slug: await newTeacherSlug(read.fields.display_name) }).select("id, slug").single();
  if (error || !saved) { console.error(error); redirect(`${back}&error=${say("Couldn’t save the page. Please try again.")}`); }
  const changes = old ? teacherChanges(old, read.fields) : [];
  if (!old || changes.length) await hostDid(v, { entity: "teacher", id: saved!.id, action: old ? "edit" : "create", label: read.fields.display_name, link: `/teachers/${saved!.slug}`, changes, merge: true });
  if (!old) await notify.moderators(await moderatorEmails("hosts"), `New teacher page: ${read.fields.display_name}`, `/moderate/hosts/${v.host.id}`, `${v.host.name} added a page for a teacher who works with them.`);
  redirect("/host/teachers?saved=1");
}

export async function removeTeamTeacher(f: FormData) {
  const v = await requireHost("/host/teachers");
  const id = String(f.get("id") ?? "");
  // Only pages this host made. A teacher's own page is theirs.
  const { data: gone } = isId(id) && f.get("confirm") === "on" ? await admin().from("teachers").delete().eq("id", id).eq("host_id", v.host.id).is("user_id", null).select("id, display_name") : { data: null };
  if (gone?.length) await hostDid(v, { entity: "teacher", id: gone[0].id, action: "remove", label: gone[0].display_name });
  redirect("/host/teachers?saved=removed");
}
