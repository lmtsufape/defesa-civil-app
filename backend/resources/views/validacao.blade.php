@php
    use App\Services\ProtocoloService;
    use Illuminate\Support\Carbon;

    // Datas no horário de Pernambuco (o servidor guarda em UTC).
    $dataHora = function (?string $iso): string {
        if (!$iso) {
            return '—';
        }
        $data = Carbon::parse($iso)->setTimezone(ProtocoloService::FUSO);
        return $data->format('d/m/Y') . ' às ' . $data->format('H:i');
    };
    $data = fn (?string $iso): string => $iso ? Carbon::parse($iso)->format('d/m/Y') : '—';
    $lista = function (mixed $valor): string {
        $itens = array_filter(is_array($valor) ? $valor : [$valor], fn ($v) => is_string($v) && trim($v) !== '');
        return $itens ? implode(', ', $itens) : '—';
    };

    $situacao = match (true) {
        $codigo === null => 'busca',
        $dados === null => 'nao-encontrado',
        !$dados['integro'] => 'alterado',
        !$dados['valido'] => 'sem-assinatura',
        default => 'valido',
    };
    $statusLabel = [
        'assinado' => 'Assinado pelo analista técnico',
        'homologado' => 'Homologado pela chefia',
    ][$dados['status'] ?? ''] ?? 'Sem assinatura';
@endphp
<!DOCTYPE html>
<html lang="pt-BR">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    {{-- Dados de vistorias não devem aparecer em buscadores. --}}
    <meta name="robots" content="noindex, nofollow">
    <title>Verificação de vistoria · Defesa Civil de Garanhuns</title>
    <link rel="icon" href="{{ asset('img/logo-defesa-civil.png') }}">
    <style>
        :root {
            --azul: #0a2463;
            --azul-escuro: #071a47;
            --laranja: #f97316;
            --fundo: #f1f5f9;
            --cartao: #ffffff;
            --texto: #0f172a;
            --suave: #64748b;
            --borda: #e2e8f0;
            --verde: #15803d;
            --verde-claro: #dcfce7;
            --vermelho: #b91c1c;
            --vermelho-claro: #fee2e2;
            --amarelo: #92400e;
            --amarelo-claro: #fef3c7;
        }
        * { box-sizing: border-box; }
        body {
            margin: 0;
            font-family: system-ui, -apple-system, "Segoe UI", Roboto, Arial, sans-serif;
            background: var(--fundo);
            color: var(--texto);
            line-height: 1.5;
        }
        .container { max-width: 1120px; margin: 0 auto; padding: 0 16px; }

        /* Topo */
        .topo {
            background: linear-gradient(135deg, var(--azul) 0%, var(--azul-escuro) 100%);
            color: #fff;
            padding: 20px 0 64px;
            border-bottom: 4px solid var(--laranja);
        }
        .topo .container { display: flex; flex-direction: column; align-items: center; gap: 16px; }
        .marca { display: flex; flex-direction: column; align-items: center; gap: 8px; text-align: center; }
        .marca img { width: 72px; height: 72px; }
        .marca h1 { margin: 0; font-size: 1.15rem; }
        .marca p { margin: 0; opacity: .8; font-size: .9rem; }

        /* Busca de código */
        .busca { display: flex; gap: 8px; width: 100%; max-width: 420px; }
        .busca input {
            flex: 1;
            min-width: 0;
            padding: 11px 14px;
            border-radius: 10px;
            border: 1px solid var(--borda);
            font: inherit;
            font-family: ui-monospace, "SF Mono", Menlo, Consolas, monospace;
            text-transform: uppercase;
            letter-spacing: .04em;
        }
        .busca input::placeholder {
            text-transform: none;
            letter-spacing: normal;
            font-family: system-ui, -apple-system, "Segoe UI", Roboto, Arial, sans-serif;
        }
        .busca button {
            padding: 11px 18px;
            border: 0;
            border-radius: 10px;
            background: var(--laranja);
            color: #fff;
            font: inherit;
            font-weight: 700;
            cursor: pointer;
        }
        .busca button:hover { filter: brightness(.95); }
        .topo .busca { display: none; }

        /* Conteúdo */
        main.container { margin-top: -44px; padding-bottom: 32px; }
        /* minmax(0, 1fr): nenhum conteúdo (ex: o campo de busca) alarga a coluna além da tela */
        .grade { display: grid; grid-template-columns: minmax(0, 1fr); gap: 16px; }
        .cartao {
            background: var(--cartao);
            border-radius: 16px;
            padding: 20px;
            box-shadow: 0 4px 16px rgba(15, 23, 42, .08);
        }
        .coluna { display: flex; flex-direction: column; gap: 16px; min-width: 0; }

        .resultado { text-align: center; }
        .resultado .icone {
            width: 72px;
            height: 72px;
            border-radius: 50%;
            display: inline-flex;
            align-items: center;
            justify-content: center;
            font-size: 2.2rem;
            font-weight: 700;
        }
        .resultado h2 { margin: 12px 0 4px; font-size: 1.4rem; }
        .resultado p { margin: 0; color: var(--suave); }
        .valido .icone { background: var(--verde-claro); color: var(--verde); }
        .valido h2 { color: var(--verde); }
        .alterado .icone, .nao-encontrado .icone { background: var(--vermelho-claro); color: var(--vermelho); }
        .alterado h2, .nao-encontrado h2 { color: var(--vermelho); }
        .sem-assinatura .icone { background: var(--amarelo-claro); color: var(--amarelo); }
        .sem-assinatura h2 { color: var(--amarelo); }
        .busca-inicial .icone { background: var(--fundo); color: var(--azul); }
        .busca-inicial .busca { margin: 16px auto 0; }
        .busca-inicial .busca input { border-color: var(--suave); }

        .codigo {
            margin-top: 16px;
            padding: 10px;
            border-radius: 10px;
            background: var(--fundo);
            font-family: ui-monospace, "SF Mono", Menlo, Consolas, monospace;
            font-size: 1.15rem;
            font-weight: 700;
            letter-spacing: .06em;
            word-break: break-all;
        }
        .conferido { list-style: none; margin: 16px 0 0; padding: 0; text-align: left; }
        .conferido li { display: flex; gap: 10px; padding: 6px 0; font-size: .95rem; }
        .conferido .ok { color: var(--verde); font-weight: 700; }
        .conferido .falha { color: var(--vermelho); font-weight: 700; }

        .aviso {
            border-radius: 12px;
            padding: 14px 16px;
            background: var(--amarelo-claro);
            color: var(--amarelo);
            border-left: 4px solid var(--amarelo);
        }
        .aviso a { color: inherit; font-weight: 700; }

        h3 {
            margin: 0 0 14px;
            font-size: .8rem;
            text-transform: uppercase;
            letter-spacing: .08em;
            color: var(--suave);
        }
        .ficha { margin: 0; display: grid; grid-template-columns: 1fr; }
        .campo { padding: 10px 0; border-bottom: 1px solid var(--borda); display: flex; justify-content: space-between; gap: 16px; }
        .campo dt { color: var(--suave); font-size: .95rem; }
        .campo dd { margin: 0; font-weight: 600; text-align: right; }
        .ficha .campo:last-child { border-bottom: 0; }

        .assinatura { display: flex; gap: 12px; padding: 12px 0; border-bottom: 1px solid var(--borda); }
        .assinatura:first-of-type { padding-top: 0; }
        .assinatura:last-child { border-bottom: 0; padding-bottom: 0; }
        .assinatura .marca-ok {
            flex-shrink: 0;
            width: 40px;
            height: 40px;
            border-radius: 50%;
            background: var(--verde-claro);
            color: var(--verde);
            display: flex;
            align-items: center;
            justify-content: center;
            font-weight: 700;
        }
        .assinatura strong { display: block; font-size: 1.05rem; }
        .assinatura .papel {
            display: inline-block;
            margin: 2px 0 4px;
            padding: 1px 8px;
            border-radius: 999px;
            background: var(--fundo);
            font-size: .8rem;
            font-weight: 600;
            color: var(--azul);
        }
        .assinatura span { display: block; color: var(--suave); font-size: .9rem; }

        details summary { cursor: pointer; color: var(--suave); font-size: .9rem; }
        details code {
            display: block;
            margin-top: 8px;
            font-size: .8rem;
            word-break: break-all;
            color: var(--suave);
        }
        .busca-rodape h3 { margin-bottom: 10px; }
        footer { text-align: center; color: var(--suave); font-size: .85rem; padding: 8px 16px 32px; }

        /* Computador: topo em linha, resultado à esquerda e detalhes à direita */
        @media (min-width: 900px) {
            .topo { padding: 24px 0 76px; }
            .topo .container { flex-direction: row; justify-content: space-between; }
            .marca { flex-direction: row; text-align: left; gap: 16px; }
            .marca img { width: 64px; height: 64px; }
            .marca h1 { font-size: 1.35rem; }
            .marca p { font-size: 1rem; }
            .topo .busca { display: flex; }
            .busca-rodape { display: none; }
            main.container { margin-top: -52px; }
            .grade.com-detalhes { grid-template-columns: 380px minmax(0, 1fr); align-items: start; }
            .grade.com-detalhes .resultado { position: sticky; top: 24px; }
            .grade:not(.com-detalhes) { max-width: 560px; margin: 0 auto; }
            .cartao { padding: 28px; }
            .ficha { grid-template-columns: 1fr 1fr; column-gap: 32px; }
            .campo { flex-direction: column; justify-content: flex-start; gap: 2px; }
            .campo dt { font-size: .85rem; }
            .campo dd { text-align: left; font-size: 1.05rem; }
            .ficha .campo:nth-last-child(-n + 2) { border-bottom: 0; }
        }
    </style>
</head>
<body>
    <header class="topo">
        <div class="container">
            <div class="marca">
                <img src="{{ asset('img/logo-defesa-civil.png') }}" alt="Defesa Civil de Garanhuns">
                <div>
                    <h1>Defesa Civil de Garanhuns</h1>
                    <p>Verificação de autenticidade de vistoria</p>
                </div>
            </div>
            @if ($situacao !== 'busca')
                @include('validacao-busca', ['placeholder' => 'Conferir outro código'])
            @endif
        </div>
    </header>

    <main class="container">
        <div class="grade {{ $dados ? 'com-detalhes' : '' }}">
            <section class="cartao resultado {{ $situacao === 'busca' ? 'busca-inicial' : $situacao }}">
                @if ($situacao === 'valido')
                    <span class="icone" aria-hidden="true">✓</span>
                    <h2>Documento válido</h2>
                    <p>Os dados conferem com o registro assinado na Defesa Civil.</p>
                @elseif ($situacao === 'alterado')
                    <span class="icone" aria-hidden="true">✕</span>
                    <h2>Documento não confere</h2>
                    <p>Os dados foram alterados depois da assinatura. Este documento não é válido.</p>
                @elseif ($situacao === 'sem-assinatura')
                    <span class="icone" aria-hidden="true">!</span>
                    <h2>Sem assinatura</h2>
                    <p>Esta vistoria ainda não possui assinatura registrada.</p>
                @elseif ($situacao === 'nao-encontrado')
                    <span class="icone" aria-hidden="true">?</span>
                    <h2>Código não encontrado</h2>
                    <p>Confira se o código foi digitado exatamente como aparece no documento.</p>
                @else
                    <span class="icone" aria-hidden="true">
                        <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>
                    </span>
                    <h2>Conferir uma vistoria</h2>
                    <p>Digite o código verificador impresso no rodapé do documento.</p>
                    @include('validacao-busca', ['placeholder' => 'DC-2026-XXXX-XXXX'])
                @endif

                @if ($codigo !== null)
                    <div class="codigo">{{ $codigo }}</div>
                @endif

                @if ($dados)
                    <ul class="conferido">
                        <li><span class="ok">✓</span> O código existe no registro da Defesa Civil</li>
                        @if (!empty($dados['assinaturas']))
                            <li><span class="ok">✓</span> Assinado eletronicamente</li>
                        @endif
                        @if ($dados['integro'])
                            <li><span class="ok">✓</span> Nenhum dado foi alterado depois da assinatura</li>
                        @else
                            <li><span class="falha">✕</span> Dados alterados depois da assinatura</li>
                        @endif
                    </ul>
                @endif
            </section>

            @if ($dados)
                <div class="coluna">
                    @if ($dados['retificada_por'])
                        <div class="aviso">
                            Este documento foi <strong>substituído por uma retificação</strong>. Consulte a versão mais recente:
                            <a href="{{ route('validacao.publica', $dados['retificada_por']) }}">{{ $dados['retificada_por'] }}</a>
                        </div>
                    @endif
                    @if ($dados['retifica_codigo'])
                        <div class="aviso">
                            Esta vistoria é uma retificação e substitui o documento
                            <a href="{{ route('validacao.publica', $dados['retifica_codigo']) }}">{{ $dados['retifica_codigo'] }}</a>.
                        </div>
                    @endif

                    <section class="cartao">
                        <h3>Vistoria</h3>
                        <dl class="ficha">
                            <div class="campo"><dt>Situação</dt><dd>{{ $statusLabel }}</dd></div>
                            <div class="campo"><dt>Titular</dt><dd>{{ $dados['vistoria']['titular_mascarado'] }}</dd></div>
                            <div class="campo"><dt>Localidade</dt><dd>{{ $lista($dados['vistoria']['localidade']) }}</dd></div>
                            <div class="campo"><dt>Setor</dt><dd>{{ $lista($dados['vistoria']['setor']) }}</dd></div>
                            <div class="campo"><dt>Grau de risco</dt><dd>{{ $lista($dados['vistoria']['grau_risco']) }}</dd></div>
                            <div class="campo"><dt>Data da vistoria</dt><dd>{{ $data($dados['vistoria']['data_conclusao']) }}</dd></div>
                            <div class="campo"><dt>Assinada em</dt><dd>{{ $dataHora($dados['assinado_em']) }}</dd></div>
                            <div class="campo"><dt>Encaminhamentos</dt><dd>{{ $lista($dados['vistoria']['encaminhamentos']) }}</dd></div>
                        </dl>
                    </section>

                    @if (!empty($dados['assinaturas']))
                        <section class="cartao">
                            <h3>Assinaturas</h3>
                            @foreach ($dados['assinaturas'] as $assinatura)
                                <div class="assinatura">
                                    <span class="marca-ok" aria-hidden="true">✓</span>
                                    <div>
                                        <strong>{{ $assinatura['nome_assinante'] }}</strong>
                                        <span class="papel">{{ $assinatura['papel_label'] }}</span>
                                        @php
                                            // O cargo só aparece se disser algo além do papel (ex: "Engenheiro civil").
                                            $detalhes = array_filter([
                                                $assinatura['cargo'] !== $assinatura['papel_label'] ? $assinatura['cargo'] : null,
                                                $assinatura['matricula'] ? 'Mat. ' . $assinatura['matricula'] : null,
                                            ]);
                                        @endphp
                                        @if ($detalhes)
                                            <span>{{ implode(' · ', $detalhes) }}</span>
                                        @endif
                                        <span>Assinado eletronicamente em {{ $dataHora($assinatura['assinado_em']) }}</span>
                                    </div>
                                </div>
                            @endforeach
                        </section>
                    @endif

                    @if ($dados['hash_documento'])
                        <section class="cartao">
                            <details>
                                <summary>Dados técnicos do lacre</summary>
                                <code>SHA-256: {{ $dados['hash_documento'] }}</code>
                            </details>
                        </section>
                    @endif
                </div>
            @endif

            @if ($situacao !== 'busca')
                <section class="cartao busca-rodape">
                    <h3>Conferir outro código</h3>
                    @include('validacao-busca', ['placeholder' => 'DC-2026-XXXX-XXXX'])
                </section>
            @endif
        </div>
    </main>

    <footer>
        Por proteção de dados (LGPD), esta página mostra só parte das informações da vistoria.
    </footer>
</body>
</html>
