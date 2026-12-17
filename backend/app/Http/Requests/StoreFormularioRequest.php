<?php

namespace App\Http\Requests;

class StoreFormularioRequest extends FormularioRequest
{
    protected function regraObrigatoria(): string
    {
        return 'required|string|max:255';
    }
}

