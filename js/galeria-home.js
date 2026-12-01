/* ============================================================
   Galeria na página principal — fotos do evento mais recente.
   Mostra até 6 fotos do último álbum publicado; clicar amplia
   (lightbox de site.js). Sem álbum publicado, a seção some.
   ============================================================ */

import { clientePublico, configurado, dataDoEvento, escapar } from "./supabase.js";
import { cartaoVideo, ativarVideos } from "./videos.js";

const secao = document.getElementById("secao-galeria");
const caixa = document.getElementById("home-album");
const MAX = 6;

if (secao) montar();

async function montar() {
  if (!configurado) return secao.remove();

  try {
    const sb = clientePublico();
    const { data: albuns, error } = await sb
      .from("albuns")
      .select("id, titulo, data_evento, fotos(count), videos(count)")
      .eq("publicado", true)
      .order("data_evento", { ascending: false, nullsFirst: false })
      .order("criado_em", { ascending: false })
      .limit(5);
    if (error) throw error;

    const conta = (a) => ({ fotos: a.fotos?.[0]?.count ?? 0, videos: a.videos?.[0]?.count ?? 0 });
    const album = albuns.find((a) => conta(a).fotos + conta(a).videos > 0);
    if (!album) return secao.remove();
    const n = conta(album);

    // Com fotos, a seção mostra fotos e aponta para os vídeos. Álbum só de
    // vídeo mostra os vídeos — até 3, para não pesar a página principal.
    let fotos = [], videos = [];
    if (n.fotos) {
      const r = await sb.from("fotos").select("url, legenda").eq("album_id", album.id)
        .order("ordem", { ascending: true }).order("criado_em", { ascending: true }).limit(MAX);
      if (r.error) throw r.error;
      fotos = r.data;
    } else {
      const r = await sb.from("videos").select("plataforma, tipo, codigo, legenda").eq("album_id", album.id)
        .order("ordem", { ascending: true }).order("criado_em", { ascending: true }).limit(3);
      if (r.error) throw r.error;
      videos = r.data;
    }
    if (!fotos.length && !videos.length) return secao.remove();

    render(album, n, fotos, videos);
  } catch (erro) {
    // falha de rede ou banco: a página principal segue sem a seção
    console.error("[galeria-home]", erro);
    secao.remove();
  }
}

function render(a, n, fotos, videos) {
  const link = `album.html?id=${encodeURIComponent(a.id)}`;
  const data = dataDoEvento(a.data_evento);
  const quantos = [
    n.fotos ? `${n.fotos} ${n.fotos === 1 ? "foto" : "fotos"}` : "",
    n.videos ? `${n.videos} ${n.videos === 1 ? "vídeo" : "vídeos"}` : "",
  ].filter(Boolean).join(" · ");
  const extras = [];
  if (n.fotos > fotos.length) extras.push(`<a href="${link}" class="rota">Ver o álbum completo (${n.fotos} fotos) &rarr;</a>`);
  if (n.videos && fotos.length) extras.push(`<a href="${link}#album-videos" class="rota">Assistir ${n.videos === 1 ? "ao vídeo" : `aos ${n.videos} vídeos`} do evento &rarr;</a>`);
  if (n.videos > videos.length && videos.length) extras.push(`<a href="${link}" class="rota">Ver todos os ${n.videos} vídeos &rarr;</a>`);

  caixa.innerHTML = `
    <div class="home-album-cab revela">
      <a href="${link}" class="home-album-tit">${escapar(a.titulo)}</a>
      <span class="chapeu mudo">${escapar([data, quantos].filter(Boolean).join(" · "))}</span>
    </div>
    ${fotos.length ? `<div class="home-fotos" data-galeria>
      ${fotos.filter((f) => /^https:\/\//.test(f.url)).map((f, i) => `
      <figure class="g-item revela${["", " atraso-1", " atraso-2"][i % 3]}">
        <a href="${escapar(f.url)}">
          <img src="${escapar(f.url)}" loading="lazy" alt="${escapar(f.legenda || `Foto do evento ${a.titulo}`)}">
        </a>
        ${f.legenda ? `<figcaption>${escapar(f.legenda)}</figcaption>` : ""}
      </figure>`).join("")}
    </div>` : ""}
    ${videos.length ? `<div class="album-videos home-videos">${videos.map((v) => cartaoVideo(v, a.titulo)).join("")}</div>` : ""}
    ${extras.length ? `<div class="home-album-mais">${extras.join("")}</div>` : ""}`;
  caixa.hidden = false;
  if (videos.length) ativarVideos();
  window.RM?.revelar?.(caixa);
}
