/* ============================================================
   VÍDEOS — YouTube e Instagram dentro dos álbuns.

   O vídeo mora na plataforma; o banco guarda só plataforma, tipo e
   código. O player é montado aqui a partir desses três, nunca do link
   que alguém colou: assim nenhuma outra página entra no site.

   O player só carrega no clique. Até lá é uma imagem com o botão de
   play: a página abre rápido e nem o Google nem a Meta recebem nada
   de quem só passou pela galeria (o aviso de privacidade conta com isso).
   ============================================================ */

import { escapar } from "./supabase.js";

const YT_ID = /^[A-Za-z0-9_-]{11}$/;
const IG_COD = /^[A-Za-z0-9_-]{5,64}$/;

/**
 * Lê um link colado e devolve { plataforma, tipo, codigo, url } ou null.
 * Aceita os formatos que o celular e o computador costumam copiar:
 *   youtube.com/watch?v=…, youtu.be/…, youtube.com/shorts/…, /live/…, /embed/…
 *   instagram.com/p/…, /reel/…, /reels/…, /tv/…, inclusive com o @ do perfil antes
 */
export function analisarLink(texto) {
  let u;
  try { u = new URL(String(texto || "").trim()); } catch { return null; }
  if (u.protocol !== "https:" && u.protocol !== "http:") return null;

  const host = u.hostname.toLowerCase().replace(/^(www|m|music)\./, "");
  const partes = u.pathname.split("/").filter(Boolean);

  if (host === "youtu.be") {
    return youtube(partes[0], "video");
  }
  if (host === "youtube.com" || host === "youtube-nocookie.com") {
    if (partes[0] === "watch") return youtube(u.searchParams.get("v"), "video");
    if (partes[0] === "shorts") return youtube(partes[1], "short");
    if (["live", "embed", "v"].includes(partes[0])) return youtube(partes[1], "video");
    return null;
  }
  if (host === "instagram.com") {
    const i = partes.findIndex((p) => ["p", "reel", "reels", "tv"].includes(p));
    if (i < 0) return null;
    const tipo = partes[i] === "reels" ? "reel" : partes[i];
    const codigo = partes[i + 1];
    if (!IG_COD.test(codigo || "")) return null;
    return { plataforma: "instagram", tipo, codigo, url: `https://www.instagram.com/${tipo}/${codigo}/` };
  }
  return null;
}

function youtube(id, tipo) {
  if (!YT_ID.test(id || "")) return null;
  const url = tipo === "short"
    ? `https://www.youtube.com/shorts/${id}`
    : `https://www.youtube.com/watch?v=${id}`;
  return { plataforma: "youtube", tipo, codigo: id, url };
}

/** O banco já barra códigos fora do formato; conferir de novo custa nada. */
function valido(v) {
  if (v.plataforma === "youtube") return YT_ID.test(v.codigo) && ["video", "short"].includes(v.tipo);
  if (v.plataforma === "instagram") return IG_COD.test(v.codigo) && ["p", "reel", "tv"].includes(v.tipo);
  return false;
}

export function miniatura(v) {
  return v.plataforma === "youtube" && YT_ID.test(v.codigo)
    ? `https://i.ytimg.com/vi/${v.codigo}/hqdefault.jpg`
    : null;
}

export function linkOriginal(v) {
  if (v.plataforma === "youtube") {
    return v.tipo === "short" ? `https://www.youtube.com/shorts/${v.codigo}` : `https://www.youtube.com/watch?v=${v.codigo}`;
  }
  return `https://www.instagram.com/${v.tipo}/${v.codigo}/`;
}

function enderecoDoPlayer(v) {
  if (v.plataforma === "youtube") {
    // youtube-nocookie: o Google só grava cookie depois que a pessoa dá play
    return `https://www.youtube-nocookie.com/embed/${v.codigo}?autoplay=1&rel=0&playsinline=1`;
  }
  // o mesmo código serve para post, reel e IGTV no player embutido
  return `https://www.instagram.com/p/${v.codigo}/embed/`;
}

const vertical = (v) => v.tipo === "short" || v.plataforma === "instagram";
const nomePlataforma = (v) => (v.plataforma === "youtube" ? "YouTube" : "Instagram");

const ICONE_PLAY = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.5v13l11-6.5z" fill="currentColor"/></svg>`;
const ICONE_INSTAGRAM = `<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.6"><rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4.2"/><circle cx="17.4" cy="6.6" r="1" fill="currentColor" stroke="none"/></svg>`;

/** Cartão do vídeo, com a capa e o botão de play. O player entra no clique. */
export function cartaoVideo(v, titulo = "") {
  if (!valido(v)) return "";
  const nome = nomePlataforma(v);
  const capa = miniatura(v);
  const rotulo = v.legenda || (titulo ? `Vídeo de ${titulo}` : `Vídeo no ${nome}`);
  return `
  <figure class="v-item v-${v.plataforma}${vertical(v) ? " v-vertical" : ""}"
          data-video data-plataforma="${v.plataforma}" data-tipo="${v.tipo}" data-codigo="${v.codigo}">
    <div class="v-tela">
      <button type="button" class="v-play" aria-label="Assistir: ${escapar(rotulo)}">
        ${capa ? `<img src="${capa}" alt="" loading="lazy">` : `<span class="v-ig-fundo">${ICONE_INSTAGRAM}</span>`}
        <span class="v-botao">${ICONE_PLAY}</span>
        <span class="v-selo">${nome}</span>
      </button>
    </div>
    <figcaption>
      ${v.legenda ? `<span>${escapar(v.legenda)}</span>` : ""}
      <a href="${linkOriginal(v)}" target="_blank" rel="noopener">Abrir no ${nome} &nearr;</a>
    </figcaption>
  </figure>`;
}

/* ---- player sob demanda ---------------------------------------- */

let ligado = false;

/** Liga o clique dos cartões (uma vez por página) e o ajuste de altura do Instagram. */
export function ativarVideos() {
  if (ligado) return;
  ligado = true;

  document.addEventListener("click", (e) => {
    const botao = e.target.closest?.(".v-play");
    if (!botao) return;
    const fig = botao.closest("[data-video]");
    const v = { plataforma: fig.dataset.plataforma, tipo: fig.dataset.tipo, codigo: fig.dataset.codigo };
    if (!valido(v)) return;

    const quadro = document.createElement("iframe");
    quadro.src = enderecoDoPlayer(v);
    quadro.title = botao.getAttribute("aria-label") || `Vídeo no ${nomePlataforma(v)}`;
    quadro.allow = "autoplay; encrypted-media; picture-in-picture; fullscreen; clipboard-write";
    quadro.allowFullscreen = true;
    // o YouTube recusa tocar sem saber de qual site vem o pedido
    quadro.referrerPolicy = "strict-origin-when-cross-origin";
    if (v.plataforma === "instagram") quadro.scrolling = "no";

    const tela = fig.querySelector(".v-tela");
    tela.replaceChildren(quadro);
    fig.classList.add("tocando");
  });

  // O player do Instagram avisa a própria altura (é o que o embed.js oficial
  // usa). Sem isso, a moldura ou corta o vídeo ou sobra espaço em branco.
  window.addEventListener("message", (e) => {
    if (e.origin !== "https://www.instagram.com") return;
    let dados = e.data;
    if (typeof dados === "string") { try { dados = JSON.parse(dados); } catch { return; } }
    const altura = Number(dados?.details?.height);
    if (dados?.type !== "MEASURE" || !(altura > 100 && altura < 3000)) return;
    for (const f of document.querySelectorAll(".v-instagram iframe")) {
      if (f.contentWindow === e.source) f.style.height = `${Math.ceil(altura)}px`;
    }
  });
}
