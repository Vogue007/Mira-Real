// Texto do e-mail com o resultado da verificação 18+. Sem rede e sem segredo, para poder ser testado fora do Supabase.
// Nunca leva nome, CPF, número do documento nem data de nascimento: só o resultado e, na recusa, o motivo.
type Lang = "pt" | "en" | "es";
const T = {
  pt: { okS: "Sua verificação foi aprovada", okT: "Verificação aprovada", ok: "Sua idade foi confirmada. As partidas valendo NC e os saques já estão liberados na sua conta.",
    noS: "Sua verificação não foi aprovada", noT: "Verificação não aprovada", no: "Conferimos seus dados e, desta vez, a verificação não foi aprovada.", why: "Motivo", again: "Para tentar de novo, abra o jogo, entre na sua carteira e refaça a verificação. Use um documento válido, com foto nítida e sem cortes.",
    minor: "As partidas valendo NC e os saques são só para maiores de 18 anos.", btn: "Abrir a NEEWHONOR", foot: "Aviso automático da NEEWHONOR. Nunca pedimos senha, código ou documento por e-mail." },
  en: { okS: "Your verification was approved", okT: "Verification approved", ok: "Your age is confirmed. Matches played for NC and withdrawals are now unlocked on your account.",
    noS: "Your verification was not approved", noT: "Verification not approved", no: "We checked your details and the verification was not approved this time.", why: "Reason", again: "To try again, open the game, go to your wallet and redo the verification. Use a valid document, with a sharp, uncropped photo.",
    minor: "Matches played for NC and withdrawals are only for people aged 18 or older.", btn: "Open NEEWHONOR", foot: "Automatic notice from NEEWHONOR. We never ask for passwords, codes or documents by email." },
  es: { okS: "Tu verificación fue aprobada", okT: "Verificación aprobada", ok: "Tu edad está confirmada. Las partidas por NC y los retiros ya están habilitados en tu cuenta.",
    noS: "Tu verificación no fue aprobada", noT: "Verificación no aprobada", no: "Revisamos tus datos y esta vez la verificación no fue aprobada.", why: "Motivo", again: "Para intentarlo de nuevo, abre el juego, entra en tu cartera y repite la verificación. Usa un documento válido, con una foto nítida y sin cortes.",
    minor: "Las partidas por NC y los retiros son solo para mayores de 18 años.", btn: "Abrir NEEWHONOR", foot: "Aviso automático de NEEWHONOR. Nunca pedimos contraseñas, códigos ni documentos por correo." },
};
// Motivos que o próprio sistema escreve (kyc_auto_result). O que a pessoa do admin escreveu vai como está.
const WHY: Record<string, [string, string]> = {
  "não deu para ler o documento inteiro": ["the whole document could not be read", "no se pudo leer el documento completo"],
  "é preciso ter 18 anos ou mais": ["you must be 18 or older", "debes tener 18 años o más"],
  "preencha antes seu país, cidade e telefone": ["first fill in your country, city and phone", "completa antes tu país, ciudad y teléfono"],
  "este documento já está em outra conta": ["this document is already on another account", "este documento ya está en otra cuenta"],
};
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

export function kycMail(m: { kind: string; lang: string; note?: string | null }, site: string) {
  const lang = (m.lang in T ? m.lang : "pt") as Lang, t = T[lang], ok = m.kind === "approved";
  const raw = ok ? "" : (m.note ?? "").trim(), known = WHY[raw], said = known && lang !== "pt" ? known[lang === "en" ? 0 : 1] : raw;
  const why = said && said[0].toUpperCase() + said.slice(1) + (/[.!?]$/.test(said) ? "" : ".");
  const lines = ok ? [t.ok] : [t.no, raw === "é preciso ter 18 anos ou mais" ? t.minor : t.again];
  const p = (s: string) => `<p style="margin:0 0 16px;font-size:16px;line-height:1.5">${s}</p>`;
  const html = `<!DOCTYPE html><html lang="${lang}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"></head><body style="margin:0;background:#f3f1ec;color:#1d1a12;font-family:Arial,Helvetica,sans-serif"><table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:24px 12px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background:#ffffff;border-radius:10px"><tr><td style="padding:28px">`
    + `<p style="margin:0 0 20px;font-size:14px;font-weight:bold;letter-spacing:2px">NEEWHONOR</p><h1 style="margin:0 0 16px;font-size:24px;line-height:1.25">${t[ok ? "okT" : "noT"]}</h1>`
    + p(lines[0]) + (why ? p(`<b>${t.why}:</b> ${esc(why).replace(/\r?\n/g, "<br>")}`) : "") + lines.slice(1).map(p).join("")
    + `<p style="margin:24px 0"><a href="${esc(site)}" style="display:inline-block;background:#ffb636;color:#161308;padding:12px 22px;border-radius:8px;font-weight:bold;text-decoration:none">${t.btn}</a></p><p style="margin:0;font-size:13px;line-height:1.5;color:#6b6557">${t.foot}</p></td></tr></table></td></tr></table></body></html>`;
  const text = [t[ok ? "okT" : "noT"], lines[0], why && `${t.why}: ${why}`, ...lines.slice(1), `${t.btn}: ${site}`, t.foot].filter(Boolean).join("\n\n");
  return { subject: `NEEWHONOR: ${t[ok ? "okS" : "noS"]}`, html, text };
}
