export type CodegenLanguageId =
  | 'curl'
  | 'javascript'
  | 'typescript'
  | 'nodejs_axios'
  | 'python'
  | 'php'
  | 'go'
  | 'java'
  | 'csharp'
  | 'rust'
  | 'ruby'
  | 'dart'
  | 'kotlin'
  | 'swift';

export type CodegenAuthMethod = 'x-api-key' | 'bearer';

export interface CodegenLanguageMeta {
  id: CodegenLanguageId;
  label: string;
  short: string;
  ext: string;
}

export const CODEGEN_LANGUAGES: CodegenLanguageMeta[] = [
  { id: 'curl', label: 'cURL', short: 'SH', ext: 'sh' },
  { id: 'javascript', label: 'JavaScript', short: 'JS', ext: 'js' },
  { id: 'typescript', label: 'TypeScript', short: 'TS', ext: 'ts' },
  { id: 'nodejs_axios', label: 'Node.js Axios', short: 'AX', ext: 'js' },
  { id: 'python', label: 'Python', short: 'PY', ext: 'py' },
  { id: 'php', label: 'PHP', short: 'PHP', ext: 'php' },
  { id: 'go', label: 'Go', short: 'GO', ext: 'go' },
  { id: 'java', label: 'Java', short: 'JV', ext: 'java' },
  { id: 'csharp', label: 'C# (.NET)', short: 'C#', ext: 'cs' },
  { id: 'rust', label: 'Rust', short: 'RS', ext: 'rs' },
  { id: 'ruby', label: 'Ruby', short: 'RB', ext: 'rb' },
  { id: 'dart', label: 'Dart / Flutter', short: 'DR', ext: 'dart' },
  { id: 'kotlin', label: 'Kotlin', short: 'KT', ext: 'kt' },
  { id: 'swift', label: 'Swift', short: 'SW', ext: 'swift' },
];

export interface CodegenParams {
  baseUrl: string;
  endpoint: '/api/v1/health' | '/api/v1/freefire/account' | '/api/v1/pubg/account';
  authMethod: CodegenAuthMethod;
  uid?: string;
  region?: string;
  extraParams?: Record<string, string>;
}

export function buildDeveloperRequestUrl(params: CodegenParams): string {
  const cleanOrigin = params.baseUrl.replace(/\/+$/, '').replace(/\/api\/v1$/, '');
  const search = new URLSearchParams();
  if (params.endpoint === '/api/v1/freefire/account') {
    search.set('uid', (params.uid || '').trim() || 'YOUR_UID');
    search.set('region', (params.region || 'AUTO').trim().toUpperCase() || 'AUTO');
  } else if (params.endpoint === '/api/v1/pubg/account') {
    search.set('uid', (params.uid || '').trim() || 'YOUR_UID');
    search.set('region', (params.region || 'GLOBAL').trim().toUpperCase() || 'GLOBAL');
  }
  if (params.extraParams) {
    for (const [k, v] of Object.entries(params.extraParams)) {
      const key = k.trim();
      const val = v.trim();
      if (!key || !val || search.has(key)) continue;
      if (['api_key', 'apikey', 'key', 'token', 'access_token'].includes(key.toLowerCase())) continue;
      search.set(key, val);
    }
  }
  const qs = search.toString();
  return `${cleanOrigin}${params.endpoint}${qs ? `?${qs}` : ''}`;
}

export function generateDeveloperCodeSnippet(
  lang: CodegenLanguageId,
  params: CodegenParams
): string {
  const url = buildDeveloperRequestUrl(params);
  const headerName = params.authMethod === 'bearer' ? 'Authorization' : 'X-API-Key';
  const headerValue = params.authMethod === 'bearer' ? 'Bearer YOUR_API_KEY' : 'YOUR_API_KEY';

  switch (lang) {
    case 'curl':
      return `curl -X GET "${url}" \\
  -H "${headerName}: ${headerValue}" \\
  -H "Accept: application/json"`;

    case 'javascript':
      return `const response = await fetch("${url}", {
  method: "GET",
  headers: {
    "${headerName}": "${headerValue}",
    "Accept": "application/json",
  },
});

if (!response.ok) {
  throw new Error(\`HTTP \${response.status}: \${await response.text()}\`);
}

const data = await response.json();
console.log(data);`;

    case 'typescript':
      return `interface KryptonApiResponse<T = unknown> {
  ok: boolean;
  game?: "freefire" | "pubg";
  data?: T;
  errorCode?: string;
  error?: string;
}

const response = await fetch("${url}", {
  method: "GET",
  headers: {
    "${headerName}": "${headerValue}",
    "Accept": "application/json",
  },
});

const payload = (await response.json()) as KryptonApiResponse;
if (!response.ok || !payload.ok) {
  throw new Error(payload.error ?? \`HTTP \${response.status}\`);
}

console.log(payload);`;

    case 'nodejs_axios':
      return `import axios from "axios";

const { data } = await axios.get("${url}", {
  headers: {
    "${headerName}": "${headerValue}",
    "Accept": "application/json",
  },
  timeout: 15000,
});

console.log(data);`;

    case 'python':
      return `import requests

url = "${url}"
headers = {
    "${headerName}": "${headerValue}",
    "Accept": "application/json",
}

response = requests.get(url, headers=headers, timeout=15)
response.raise_for_status()
print(response.json())`;

    case 'php':
      return `<?php
$ch = curl_init("${url}");
curl_setopt_array($ch, [
    CURLOPT_RETURNTRANSFER => true,
    CURLOPT_TIMEOUT => 15,
    CURLOPT_HTTPHEADER => [
        "${headerName}: ${headerValue}",
        "Accept: application/json",
    ],
]);

$response = curl_exec($ch);
$status = curl_getinfo($ch, CURLINFO_HTTP_CODE);
curl_close($ch);

echo "HTTP {$status}\\n";
echo $response;`;

    case 'go':
      return `package main

import (
	"fmt"
	"io"
	"net/http"
	"time"
)

func main() {
	client := &http.Client{Timeout: 15 * time.Second}
	req, err := http.NewRequest("GET", "${url}", nil)
	if err != nil {
		panic(err)
	}
	req.Header.Set("${headerName}", "${headerValue}")
	req.Header.Set("Accept", "application/json")

	resp, err := client.Do(req)
	if err != nil {
		panic(err)
	}
	defer resp.Body.Close()

	body, _ := io.ReadAll(resp.Body)
	fmt.Printf("HTTP %d\\n%s\\n", resp.StatusCode, string(body))
}`;

    case 'java':
      return `import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;

public class KryptonApiClient {
    public static void main(String[] args) throws Exception {
        HttpClient client = HttpClient.newHttpClient();
        HttpRequest request = HttpRequest.newBuilder()
            .uri(URI.create("${url}"))
            .header("${headerName}", "${headerValue}")
            .header("Accept", "application/json")
            .GET()
            .build();

        HttpResponse<String> response = client.send(request, HttpResponse.BodyHandlers.ofString());
        System.out.println("HTTP " + response.statusCode());
        System.out.println(response.body());
    }
}`;

    case 'csharp':
      return `using System.Net.Http;
using System.Threading.Tasks;

using var client = new HttpClient();
client.DefaultRequestHeaders.Add("${headerName}", "${headerValue}");
client.DefaultRequestHeaders.Add("Accept", "application/json");

var response = await client.GetAsync("${url}");
var body = await response.Content.ReadAsStringAsync();

Console.WriteLine($"HTTP {(int)response.StatusCode}");
Console.WriteLine(body);`;

    case 'rust':
      return `use reqwest::header::{ACCEPT, HeaderMap, HeaderValue};

#[tokio::main]
async fn main() -> Result<(), Box<dyn std::error::Error>> {
    let mut headers = HeaderMap::new();
    headers.insert("${headerName.toLowerCase()}", HeaderValue::from_static("${headerValue}"));
    headers.insert(ACCEPT, HeaderValue::from_static("application/json"));

    let client = reqwest::Client::new();
    let res = client.get("${url}").headers(headers).send().await?;
    println!("HTTP {}", res.status());
    println!("{}", res.text().await?);
    Ok(())
}`;

    case 'ruby':
      return `require "net/http"
require "uri"

uri = URI("${url}")
request = Net::HTTP::Get.new(uri)
request["${headerName}"] = "${headerValue}"
request["Accept"] = "application/json"

response = Net::HTTP.start(uri.hostname, uri.port, use_ssl: uri.scheme == "https") do |http|
  http.request(request)
end

puts "HTTP #{response.code}"
puts response.body`;

    case 'dart':
      return `import 'package:http/http.dart' as http;

Future<void> fetchKrypton() async {
  final uri = Uri.parse('${url}');
  final response = await http.get(
    uri,
    headers: {
      '${headerName}': '${headerValue}',
      'Accept': 'application/json',
    },
  );

  print('HTTP \${response.statusCode}');
  print(response.body);
}`;

    case 'kotlin':
      return `import java.net.HttpURLConnection
import java.net.URL

fun main() {
    val connection = URL("${url}").openConnection() as HttpURLConnection
    connection.requestMethod = "GET"
    connection.setRequestProperty("${headerName}", "${headerValue}")
    connection.setRequestProperty("Accept", "application/json")
    connection.connectTimeout = 15000
    connection.readTimeout = 15000

    val code = connection.responseCode
    val stream = if (code in 200..299) connection.inputStream else connection.errorStream
    println("HTTP $code")
    println(stream.bufferedReader().use { it.readText() })
}`;

    case 'swift':
      return `import Foundation

guard let url = URL(string: "${url}") else { fatalError("Invalid URL") }
var request = URLRequest(url: url)
request.httpMethod = "GET"
request.setValue("${headerValue}", forHTTPHeaderField: "${headerName}")
request.setValue("application/json", forHTTPHeaderField: "Accept")

let (data, response) = try await URLSession.shared.data(for: request)
if let http = response as? HTTPURLResponse {
    print("HTTP \\(http.statusCode)")
}
print(String(data: data, encoding: .utf8) ?? "")`;
  }
}
