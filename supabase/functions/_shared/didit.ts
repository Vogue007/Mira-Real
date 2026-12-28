// Leitura da resposta da Didit (docs.didit.me, API v3). Sem rede e sem segredo, para poder ser testada fora do Supabase.
const A3 = "ABWAW AFGAF AGOAO AIAAI ALAAX ALBAL ANDAD AREAE ARGAR ARMAM ASMAS ATAAQ ATFTF ATGAG AUSAU AUTAT AZEAZ BDIBI BELBE BENBJ BESBQ BFABF BGDBD BGRBG BHRBH BHSBS BIHBA BLMBL BLRBY BLZBZ BMUBM BOLBO BRABR BRBBB BRNBN BTNBT BVTBV BWABW CAFCF CANCA CCKCC CHECH CHLCL CHNCN CIVCI CMRCM CODCD COGCG COKCK COLCO COMKM CPVCV CRICR CUBCU CUWCW CXRCX CYMKY CYPCY CZECZ DEUDE DJIDJ DMADM DNKDK DOMDO DZADZ ECUEC EGYEG ERIER ESHEH ESPES ESTEE ETHET FINFI FJIFJ FLKFK FRAFR FROFO FSMFM GABGA GBRGB GEOGE GGYGG GHAGH GIBGI GINGN GLPGP GMBGM GNBGW GNQGQ GRCGR GRDGD GRLGL GTMGT GUFGF GUMGU GUYGY HKGHK HMDHM HNDHN HRVHR HTIHT HUNHU IDNID IMNIM INDIN IOTIO IRLIE IRNIR IRQIQ ISLIS ISRIL ITAIT JAMJM JEYJE JORJO JPNJP KAZKZ KENKE KGZKG KHMKH KIRKI KNAKN KORKR KWTKW LAOLA LBNLB LBRLR LBYLY LCALC LIELI LKALK LSOLS LTULT LUXLU LVALV MACMO MAFMF MARMA MCOMC MDAMD MDGMG MDVMV MEXMX MHLMH MKDMK MLIML MLTMT MMRMM MNEME MNGMN MNPMP MOZMZ MRTMR MSRMS MTQMQ MUSMU MWIMW MYSMY MYTYT NAMNA NCLNC NERNE NFKNF NGANG NICNI NIUNU NLDNL NORNO NPLNP NRUNR NZLNZ OMNOM PAKPK PANPA PCNPN PERPE PHLPH PLWPW PNGPG POLPL PRIPR PRKKP PRTPT PRYPY PSEPS PYFPF QATQA REURE ROURO RUSRU RWARW SAUSA SDNSD SENSN SGPSG SGSGS SHNSH SJMSJ SLBSB SLESL SLVSV SMRSM SOMSO SPMPM SRBRS SSDSS STPST SURSR SVKSK SVNSI SWESE SWZSZ SXMSX SYCSC SYRSY TCATC TCDTD TGOTG THATH TJKTJ TKLTK TKMTM TLSTL TONTO TTOTT TUNTN TURTR TUVTV TWNTW TZATZ UGAUG UKRUA UMIUM URYUY USAUS UZBUZ VATVA VCTVC VENVE VGBVG VIRVI VNMVN VUTVU WLFWF WSMWS YEMYE ZAFZA ZMBZM ZWEZW XKXXK D<<DE";
const alpha2 = (c: unknown) => { const s = String(c ?? "").toUpperCase(); return /^[A-Z]{2}$/.test(s) ? s : A3.split(" ").find((x) => x.slice(0, -2) === s)?.slice(-2) ?? ""; };
// deno-lint-ignore no-explicit-any
type Any = any;
const digits = (v: unknown) => String(v ?? "").replace(/\D/g, "");
const cpfOk = (c: string) => {
  if (!/^\d{11}$/.test(c) || /^(\d)\1{10}$/.test(c)) return false;
  const d = (n: number) => { let s = 0; for (let i = 0; i < n; i++) s += Number(c[i]) * (n + 1 - i); return (s * 10) % 11 % 10; };
  return d(9) === Number(c[9]) && d(10) === Number(c[10]);
};
const kind = (t: unknown) => { const s = String(t ?? "").toLowerCase(); return /passport/.test(s) ? "passport" : /driv/.test(s) ? "driver" : /residen/.test(s) ? "residence" : "id_card"; };
const word = (v: unknown) => String(v ?? "").toLowerCase().replace(/_/g, " ");
const ok = (v: Any) => word(v?.status) === "approved";

// O fluxo precisa estar publicado e ter documento (OCR), prova de vida e comparação do rosto. features vem como "OCR + LIVENESS + FACE_MATCH"; em outros pontos da API, como lista.
export function usable(workflow: Any) {
  const v = workflow?.features, f = (Array.isArray(v) ? v : String(v ?? "").split(/[+,]/)).map((x: Any) => String(x?.feature ?? x).trim().toUpperCase().replace(/[\s-]+/g, "_"));
  return !workflow?.is_archived && word(workflow?.status ?? "published") === "published" && (f.includes("OCR") || f.includes("ID_VERIFICATION")) && f.includes("LIVENESS") && f.includes("FACE_MATCH");
}

// Aprova só se a sessão é desta conta, foi feita de verdade (não em teste) e as três etapas passaram.
export function outcome(d: Any, user: string, live: boolean): { status: string; data?: Record<string, string> } {
  if (d?.vendor_data !== user) throw new Error("a verificação é de outra conta");
  const s = word(d.status);
  if (s === "declined") return { status: "declined" };
  if (s === "expired" || s === "abandoned" || s === "kyc expired") return { status: "expired" };
  if (s === "in review") return { status: "review" };
  if (s !== "approved") return { status: "pending" };
  const id = (d.id_verifications ?? []).find((v: Any) => ok(v) && (v.verification_method ?? "document") === "document");
  if (live && d.environment === "sandbox") return { status: "declined" };
  if (live && d.environment !== "live") { console.error("didit: resposta sem dizer se é de verdade ou de teste"); return { status: "review" }; }
  if (!id || !(d.liveness_checks ?? []).some(ok) || !(d.face_matches ?? []).some(ok)) return { status: "review" };
  const country = alpha2(id.issuing_state), cpf = country === "BR" ? [id.personal_number, id.document_number].map(digits).find(cpfOk) ?? "" : "";
  return { status: "approved", data: { name: id.full_name || [id.first_name, id.last_name].filter(Boolean).join(" "), birth: String(id.date_of_birth ?? ""), doc_type: kind(id.document_type), doc_number: String(id.document_number || id.personal_number || ""), doc_country: country, cpf } };
}
