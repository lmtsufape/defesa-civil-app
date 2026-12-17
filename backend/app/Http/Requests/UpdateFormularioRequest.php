<?php

namespace App\Http\Requests;

class UpdateFormularioRequest extends FormularioRequest
{
    protected function regraObrigatoria(): string
    {
        return 'sometimes|required|string|max:255';
    }
}

