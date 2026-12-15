
/* ==========================================
   LYRICS PLAYER — MUIE
   Letras sincronizadas com LRCLIB
   ========================================== */

window.instalarLyrics = function ({
    audio,
    player,
    btnLista,
    obterFaixa
}) {
    const btn = document.createElement('button');

    btn.type = 'button';
    btn.className = 'btn-lista btn-lyrics';

    btn.setAttribute('aria-expanded', 'false');
    btn.setAttribute('aria-controls', 'lyrics-painel');

    btn.innerHTML = `
        <svg class="icone" viewBox="0 0 24 24" aria-hidden="true">
            <path d="M12 2a4 4 0 0 0-4 4v6a4 4 0 0 0 8 0V6a4 4 0 0 0-4-4ZM5 11h2v1a5 5 0 0 0 10 0v-1h2v1a7 7 0 0 1-6 6.93V22h-2v-3.07A7 7 0 0 1 5 12Z"/>
        </svg>
        <span>Lyrics</span>
    `;

    btnLista.after(btn);

    /* PAINEL DE LETRAS */

    const panel = document.createElement('section');

    panel.id = 'lyrics-painel';
    panel.className = 'lyrics-painel';
    panel.hidden = true;

    panel.innerHTML = `
        <div class="lyrics-top">
            <span class="tag">Lyrics</span>
            <small class="lyrics-status" role="status"></small>
        </div>

        <div
            class="lyrics-scroll"
            tabindex="0"
            aria-label="Letra da música">
        </div>
    `;

    player.querySelector('.conteudo').append(panel);

    const scroll = panel.querySelector('.lyrics-scroll');
    const status = panel.querySelector('.lyrics-status');

    let rows = [];
    let active = -2;
    let controller;
    let key = '';
    let manualUntil = 0;

    const cache = new Map();

    /* INTERPRETAR ARQUIVOS LRC */

    function parse(text) {
        const offset = Number(
            text.match(/\[offset:([+-]?\d+)\]/i)?.[1] || 0
        ) / 1000;

        return text
            .split(/\r?\n/)
            .flatMap(line => {
                const stamps = [
                    ...line.matchAll(/\[(\d+):(\d+(?:\.\d+)?)\]/g)
                ];

                const words = line
                    .replace(/\[[^\]]*\]/g, '')
                    .trim();

                return stamps.map(m => ({
                    time: Math.max(
                        0,
                        Number(m[1]) * 60 +
                        Number(m[2]) +
                        offset
                    ),
                    text: words
                }));
            })
            .sort((a, b) => a.time - b.time);
    }

    /* SINCRONIZAÇÃO COM A MÚSICA */

    function sync(force = false) {
        if (panel.hidden || !rows.length) return;

        let i = rows.findLastIndex(
            r => r.time <= audio.currentTime
        );

        if (i === active && !force) return;

        active = i;

        rows.forEach((r, n) => {
            r.el.classList.toggle(
                'lyrics-active',
                n === i
            );

            r.el.classList.toggle(
                'lyrics-past',
                n < i
            );

            if (n === i) {
                r.el.setAttribute('aria-current', 'true');
            } else {
                r.el.removeAttribute('aria-current');
            }
        });

        if (
            i >= 0 &&
            (force || Date.now() > manualUntil)
        ) {
            const el = rows[i].el;

            scroll.scrollTo({
                top:
                    el.offsetTop -
                    scroll.clientHeight / 2 +
                    el.offsetHeight / 2,

                behavior: force ? 'instant' : 'smooth'
            });
        }
    }


/* ==========================================
   ANIMAÇÃO KARAOKÊ
   ========================================== */

function animarKaraoke() {
    if (!panel.hidden && rows.length) {
        const tempo = audio.currentTime;

        rows.forEach((linha, index) => {
            const palavras = linha.el.querySelectorAll(
                '.lyrics-word'
            );

            const inicio = linha.time;

            const fim = rows[index + 1]?.time ??
                (
                    Number.isFinite(audio.duration)
                        ? audio.duration
                        : inicio + 4
                );

            const duracao = Math.max(
                0.1,
                fim - inicio
            );

            const progresso = Math.max(
                0,
                Math.min(1, (tempo - inicio) / duracao)
            );

            const pesoTotal = Array.from(palavras).reduce(
                (total, palavra) =>
                    total + palavra.textContent.length,
                0
            );

            let acumulado = 0;

            palavras.forEach(palavra => {
                const peso = palavra.textContent.length;

                const preenchimento = Math.max(
                    0,
                    Math.min(
                        1,
                        (progresso * pesoTotal - acumulado) /
                        Math.max(1, peso)
                    )
                );

                palavra.style.setProperty(
                    '--progresso',
                    `${preenchimento * 100}%`
                );

                acumulado += peso;
            });
        });
    }

    requestAnimationFrame(animarKaraoke);
}

requestAnimationFrame(animarKaraoke);


    /* EXIBIR LETRAS */

    function render(data) {
        scroll.replaceChildren();

        rows = [];
        active = -2;

        if (data.instrumental) {
            status.textContent = 'Instrumental';
            return;
        }

        const parsed = parse(data.syncedLyrics || '');

        if (parsed.length) {
            status.textContent = 'Sincronizada';

            rows = parsed.map(r => {
                const el = document.createElement('button');

                el.type = 'button';
                el.className = 'lyrics-line';
               const palavras = (r.text || '♪').split(/\s+/);

palavras.forEach((palavra, index) => {
    const span = document.createElement('span');

    span.className = 'lyrics-word';
    span.textContent = palavra;

    el.appendChild(span);

    if (index < palavras.length - 1) {
        el.appendChild(document.createTextNode(' '));
    }
});

                el.onclick = () => {
                    if (Number.isFinite(audio.duration)) {
                        audio.currentTime = Math.min(
                            r.time,
                            audio.duration
                        );

                        manualUntil = 0;
                        sync(true);
                    }
                };

                scroll.append(el);

                return {
                    ...r,
                    el
                };
            });

            sync(true);

        } else if (data.plainLyrics) {

            status.textContent = 'Sem sincronização';

            const p = document.createElement('div');

            p.className = 'lyrics-plain';
            p.textContent = data.plainLyrics;

            scroll.append(p);

        } else {
            status.textContent = 'Letra indisponível';
        }
    }

    /* BUSCAR LETRAS */

    async function load() {
        if (panel.hidden) return;

        const f = obterFaixa();

        if (!f) return;

        const next = f.src;

        if (key === next) return;

        key = next;

        controller?.abort();
        controller = new AbortController();

        const signal = controller.signal;

        rows = [];
        active = -2;
        manualUntil = 0;

        scroll.replaceChildren();

        status.textContent = 'Buscando letra…';

        /* VERIFICAR CACHE */

        if (cache.has(next)) {
            render(cache.get(next));
            return;
        }

        try {
            let data;

            /* BUSCAR ARQUIVO LRC LOCAL */

            try {
                const local = await fetch(
                    f.lyrics ||
                    f.src
                        .replace(/^musicas\//, 'lyrics/')
                        .replace(/\.[^.]+$/, '.lrc'),
                    { signal }
                );

                if (local.ok) {
                    const txt = await local.text();

                    if (parse(txt).length) {
                        data = {
                            syncedLyrics: txt
                        };
                    }
                }

            } catch (e) {
                if (signal.aborted) return;
            }

            /* BUSCAR NA API LRCLIB */

            if (!data) {
                let title = f.titulo
                    .replace(/\s*\(Official Audio\)/ig, '')
                    .trim();

                let artist = f.artista;

                /* CORRIGIR TÍTULO E ARTISTA DE IRIS */

                if (
                    title === 'Goo Goo Dolls' &&
                    artist === 'Iris'
                ) {
                    [title, artist] = [artist, title];
                }

                artist = artist.replace(
                    'ANAVITÒRIA',
                    'ANAVITÓRIA'
                );

                const params = new URLSearchParams({
                    track_name: title,
                    artist_name: artist
                });

                if (Number.isFinite(audio.duration)) {
                    params.set(
                        'duration',
                        Math.round(audio.duration)
                    );
                }

                const response = await fetch(
                    'https://lrclib.net/api/get?' + params,
                    { signal }
                );

                if (response.ok) {

                    data = await response.json();

                } else if (response.status === 404) {

                    /* BUSCA ALTERNATIVA */

                    params.delete('duration');

                    const search = await fetch(
                        'https://lrclib.net/api/search?' + params,
                        { signal }
                    );

                    if (!search.ok) {
                        throw Error('API');
                    }

                    const results = await search.json();

                    const norm = s => String(s || '')
                        .normalize('NFD')
                        .replace(/[\u0300-\u036f]/g, '')
                        .toLowerCase()
                        .replace(/[^a-z0-9]/g, '');

                    const matches = results.filter(r =>
                        norm(r.trackName) === norm(title) &&
                        norm(r.artistName).includes(
                            norm(artist.split(',')[0])
                        )
                    );

                    matches.sort((a, b) =>
                        Math.abs(a.duration - audio.duration) -
                        Math.abs(b.duration - audio.duration)
                    );

                    data = matches.find(r =>
                        r.syncedLyrics &&
                        (
                            !Number.isFinite(audio.duration) ||
                            Math.abs(
                                r.duration - audio.duration
                            ) <= 5
                        )
                    ) || matches[0];

                    if (
                        data &&
                        Number.isFinite(audio.duration) &&
                        Math.abs(
                            data.duration - audio.duration
                        ) > 5
                    ) {
                        data = {
                            plainLyrics: data.plainLyrics
                        };
                    }

                } else {
                    throw Error('API');
                }
            }

            if (signal.aborted) return;

            if (data) {
                cache.set(next, data);
                render(data);

            } else {
                status.textContent = 'Letra não encontrada';
            }

        } catch (e) {
            if (!signal.aborted) {
                status.textContent =
                    'Não foi possível buscar a letra';

                key = '';
            }
        }
    }

    /* FECHAR PAINEL */

    function close() {
        panel.hidden = true;

        btn.setAttribute('aria-expanded', 'false');

        player.classList.remove('lyrics-aberta');

        controller?.abort();

        key = '';
    }

    /* ABRIR E FECHAR LYRICS */

    btn.onclick = () => {
        if (!panel.hidden) {
            close();
            return;
        }

        player.classList.remove('lista-aberta');

        btnLista.setAttribute('aria-expanded', 'false');

        panel.hidden = false;

        btn.setAttribute('aria-expanded', 'true');

        player.classList.add('lyrics-aberta');

        load();
    };

    /* ALTERNAR ENTRE PLAYLIST E LYRICS */

    btnLista.addEventListener('click', close);

    new MutationObserver(() => {
        if (
            !player.classList.contains('aberto') &&
            !panel.hidden
        ) {
            close();
        }

    }).observe(player, {
        attributes: true,
        attributeFilter: ['class']
    });

    /* EVENTOS DO ÁUDIO */

    audio.addEventListener('loadedmetadata', load);

    audio.addEventListener('timeupdate', () => {
        sync();
    });

    audio.addEventListener('seeked', () => {
        manualUntil = 0;
        sync(true);
    });

    /* ROLAGEM MANUAL */

    scroll.addEventListener('wheel', () => {
        manualUntil = Date.now() + 4000;
    }, {
        passive: true
    });

    scroll.addEventListener('touchstart', () => {
        manualUntil = Date.now() + 4000;
    }, {
        passive: true
    });

    /* TROCAR MÚSICA */

    return {
        trocar() {
            controller?.abort();

            key = '';
            rows = [];

            scroll.replaceChildren();

            status.textContent = 'Carregando…';

            if (audio.readyState >= 1) {
                load();
            }
        }
    };
};
