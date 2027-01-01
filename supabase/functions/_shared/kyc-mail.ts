// Texto do e-mail com o resultado da verificação 18+. Sem rede e sem segredo, para poder ser testado fora do Supabase.
// Nunca leva nome, CPF, número do documento nem data de nascimento: só o resultado e, na recusa, o motivo.
type Lang = "pt" | "en" | "es";
const T = {
  pt: { okS: "Sua verificação foi aprovada", okT: "Verificação aprovada", ok: "Sua idade foi confirmada e sua conta está liberada. Agora você já pode:", can: ["Entrar em partidas valendo NC", "Pedir saques na sua carteira"],
    noS: "Sua verificação não foi aprovada", noT: "Verificação não aprovada", no: "Conferimos seus dados e, desta vez, a verificação não foi aprovada.", why: "Motivo", again: "Para tentar de novo, abra o jogo, entre na sua carteira e refaça a verificação. Use um documento válido, com foto nítida e sem cortes.",
    minor: "As partidas valendo NC e os saques são só para maiores de 18 anos.", btn: "Abrir a NEEWHONOR", got: "Você recebeu este aviso porque sua conta na NEEWHONOR passou pela verificação de idade.", foot: "Nunca pedimos senha, código ou documento por e-mail." },
  en: { okS: "Your verification was approved", okT: "Verification approved", ok: "Your age is confirmed and your account is unlocked. You can now:", can: ["Join matches played for NC", "Request withdrawals from your wallet"],
    noS: "Your verification was not approved", noT: "Verification not approved", no: "We checked your details and the verification was not approved this time.", why: "Reason", again: "To try again, open the game, go to your wallet and redo the verification. Use a valid document, with a sharp, uncropped photo.",
    minor: "Matches played for NC and withdrawals are only for people aged 18 or older.", btn: "Open NEEWHONOR", got: "You received this notice because your NEEWHONOR account went through age verification.", foot: "We never ask for passwords, codes or documents by email." },
  es: { okS: "Tu verificación fue aprobada", okT: "Verificación aprobada", ok: "Tu edad está confirmada y tu cuenta está habilitada. Ahora ya puedes:", can: ["Entrar en partidas por NC", "Pedir retiros en tu cartera"],
    noS: "Tu verificación no fue aprobada", noT: "Verificación no aprobada", no: "Revisamos tus datos y esta vez la verificación no fue aprobada.", why: "Motivo", again: "Para intentarlo de nuevo, abre el juego, entra en tu cartera y repite la verificación. Usa un documento válido, con una foto nítida y sin cortes.",
    minor: "Las partidas por NC y los retiros son solo para mayores de 18 años.", btn: "Abrir NEEWHONOR", got: "Recibiste este aviso porque tu cuenta de NEEWHONOR pasó por la verificación de edad.", foot: "Nunca pedimos contraseñas, códigos ni documentos por correo." },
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
  // Visual do jogo: fundo escuro e dourado. Tabelas e estilos na própria linha porque muitos leitores de e-mail ignoram o resto; sem as imagens, o texto continua completo.
  const base = esc(site.replace(/\/$/, "")), font = "font-family:Arial,Helvetica,sans-serif";
  const p = (s: string) => `<p style="margin:0 0 18px;${font};font-size:16px;line-height:1.55;color:#dfe5ee">${s}</p>`;
  const can = ok ? `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:0 0 18px">${t.can.map((c) => `<tr><td valign="top" style="padding:4px 12px 4px 0;${font};font-size:16px;line-height:1.5;font-weight:bold;color:#ffc857">&#10003;</td><td style="padding:4px 0;${font};font-size:16px;line-height:1.5;color:#ffffff">${c}</td></tr>`).join("")}</table>` : "";
  const reason = why ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 18px"><tr><td bgcolor="#1a2536" style="background-color:#1a2536;border-radius:8px;padding:14px 16px;${font};font-size:16px;line-height:1.5;color:#ffffff"><b style="color:#ffc857">${t.why}:</b> ${esc(why).replace(/\r?\n/g, "<br>")}</td></tr></table>` : "";
  const html = `<!DOCTYPE html><html lang="${lang}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="dark"><meta name="supported-color-schemes" content="dark"><title>${t[ok ? "okT" : "noT"]}</title></head>`
    + `<body bgcolor="#090f19" style="margin:0;padding:0;background-color:#090f19"><div style="display:none;max-height:0;overflow:hidden">${lines[0].replace(/:$/, ".").replace(/\. [^.]*\.$/, ".")}</div>`
    + `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="#090f19" style="background-color:#090f19"><tr><td align="center" style="padding:28px 12px 32px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px">`
    + `<tr><td align="center" style="padding:0 0 22px"><img src="${base}/assets/logo.png" width="58" height="60" alt="" style="display:block;border:0;margin:0 auto 10px"><span style="${font};font-size:15px;font-weight:bold;letter-spacing:5px;color:#ffc857">NEEWHONOR</span></td></tr>`
    + `<tr><td bgcolor="#0f1826" style="background-color:#0f1826;border-radius:14px;overflow:hidden">${ok ? `<img src="${base}/assets/email/topo.jpg" width="560" alt="" style="display:block;width:100%;height:auto;border:0;border-radius:14px 14px 0 0">` : ""}`
    + `<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td style="padding:${ok ? 20 : 32}px 28px 32px"><h1 style="margin:0 0 16px;${font};font-size:27px;line-height:1.2;font-weight:bold;color:#ffffff">${t[ok ? "okT" : "noT"]}</h1>`
    + p(lines[0]) + can + reason + lines.slice(1).map(p).join("")
    + `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:28px 0 0"><tr><td align="center" bgcolor="#ffb636" style="background-color:#ffb636;border-radius:10px"><a href="${base}/" style="display:block;padding:16px 20px;${font};font-size:17px;font-weight:bold;color:#161308;text-decoration:none">${t.btn}</a></td></tr></table></td></tr></table></td></tr>`
    + `<tr><td align="center" style="padding:22px 20px 0;${font};font-size:13px;line-height:1.55;color:#9aa6b8">${t.got}<br>${t.foot}</td></tr></table></td></tr></table></body></html>`;
  const text = [t[ok ? "okT" : "noT"], lines[0], ok && t.can.map((c) => `- ${c}`).join("\n"), why && `${t.why}: ${why}`, ...lines.slice(1), `${t.btn}: ${site}`, t.got, t.foot].filter(Boolean).join("\n\n");
  return { subject: `NEEWHONOR: ${t[ok ? "okS" : "noS"]}`, html, text };
}
