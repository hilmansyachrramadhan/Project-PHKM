<?php

namespace App\Services;

use Illuminate\Support\Facades\Http;

class DataScienceClient
{
    private string $baseUrl;
    private string $serviceToken;

    public function __construct()
    {
        $rawUrl = rtrim((string) config('services.wf360_ds.url', 'http://127.0.0.1:8002'), '/');
        if (str_starts_with($rawUrl, 'http://') || str_starts_with($rawUrl, 'https://')) {
            $this->baseUrl = $rawUrl;
        } else {
            $scheme = (str_contains($rawUrl, '.onrender.com') || str_contains($rawUrl, '.vercel.app'))
                ? 'https://'
                : 'http://';
            $this->baseUrl = $scheme.$rawUrl;
        }
        $this->serviceToken = (string) config('services.wf360_ds.token', 'wf360-internal-ds-token-dev');
    }

    public function post(string $path, array $payload): array
    {
        $response = Http::timeout(25)
            ->withHeaders(['X-Service-Token' => $this->serviceToken])
            ->post($this->baseUrl.$path, $payload);

        $response->throw();

        return $response->json();
    }

    public function get(string $path): array
    {
        $response = Http::timeout(25)
            ->withHeaders(['X-Service-Token' => $this->serviceToken])
            ->get($this->baseUrl.$path);

        $response->throw();

        return $response->json();
    }
}
