<form class="busca" method="get" action="{{ route('validacao.buscar') }}" role="search">
    <input
        type="text"
        name="codigo"
        placeholder="{{ $placeholder }}"
        aria-label="Código verificador"
        autocomplete="off"
        spellcheck="false"
        required
    >
    <button type="submit">Conferir</button>
</form>
