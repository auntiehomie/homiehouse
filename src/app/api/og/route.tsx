import { ImageResponse } from "next/og";

export const runtime = "edge";

export async function GET() {
  // Bundle the trusted logo; never fetch an image from the request Host.
  const logoUrl =
    "data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHZpZXdCb3g9IjAgMCA0MCA0MCIgc2hhcGUtcmVuZGVyaW5nPSJjcmlzcEVkZ2VzIj48cGF0aCBmaWxsPSIjMGIwODExIiBkPSJNMCAwaDZ2MWgtNnpNMzYgMGg0djFoLTR6TTAgMWg0djFoLTR6TTM3IDFoM3YxaC0zek0wIDJoMnYxaC0yek0zNyAyaDN2MWgtM3pNMCAzaDJ2MWgtMnpNMzggM2gydjFoLTJ6TTAgNGgxdjFoLTF6TTE5IDRoMnYxaC0yek0zOCA0aDJ2MWgtMnpNMCA1aDF2MWgtMXpNMzkgNWgxdjFoLTF6TTExIDExaDF2MWgtMXpNMTkgMTFoMnYxaC0yek0xOCAxMmgxdjFoLTF6TTIxIDEyaDF2MWgtMXpNMjYgMTRoMXYxaC0xek0xMiAxNWgxdjFoLTF6TTI3IDE1aDF2MWgtMXpNMTEgMTZoMnYxaC0yek0yNyAxNmgydjFoLTJ6TTExIDE3aDF2MWgtMXpNMjggMTdoMXYxaC0xek0xMCAxOGgxdjFoLTF6TTI5IDE4aDF2MWgtMXpNMTEgMjJoMXYxaC0xek0yOCAyMmgxdjFoLTF6TTExIDIzaDF2MWgtMXpNMjggMjNoMXYxaC0xek0xMSAyNGgxdjFoLTF6TTI4IDI0aDF2MWgtMXpNMTEgMjVoMnYxaC0yek0yNyAyNWgydjFoLTJ6TTEyIDI2aDF2MWgtMXpNMjcgMjZoMXYxaC0xek0xNCAyN2gxdjFoLTF6TTI1IDI3aDF2MWgtMXpNOSAyOGgxdjFoLTF6TTE2IDI4aDF2MWgtMXpNMjMgMjhoMXYxaC0xek0xMSAyOWgydjFoLTJ6TTI3IDI5aDJ2MWgtMnpNMTEgMzBoM3YxaC0zek0yNiAzMGgydjFoLTJ6TTEyIDMxaDN2MWgtM3pNMjQgMzFoM3YxaC0zek0xMyAzMmgydjFoLTJ6TTI1IDMyaDF2MWgtMXpNMTMgMzNoMnYxaC0yek0yNSAzM2gxdjFoLTF6TTE0IDM0aDF2MWgtMXpNMjUgMzRoMXYxaC0xek0zOSAzOWgxdjFoLTF6Ii8+PHBhdGggZmlsbD0iIzBiMDcxMiIgZD0iTTYgMGgydjFoLTJ6TTMyIDBoNHYxaC00ek00IDFoM3YxaC0zek0zNCAxaDN2MWgtM3pNMiAyaDR2MWgtNHpNMzUgMmgydjFoLTJ6TTIgM2gzdjFoLTN6TTM2IDNoMnYxaC0yek0xIDRoM3YxaC0zek0zNyA0aDF2MWgtMXpNMSA1aDJ2MWgtMnpNMzggNWgxdjFoLTF6TTAgNmgydjFoLTJ6TTE2IDZoMXYxaC0xek0zOCA2aDJ2MWgtMnpNMCA3aDF2MWgtMXpNMzkgN2gxdjFoLTF6TTAgOGgxdjFoLTF6TTM5IDhoMXYxaC0xek0yNyA5aDF2MWgtMXpNMjggMTBoMXYxaC0xek0yOSAxMWgxdjFoLTF6TTI4IDI2aDF2MWgtMXpNMzkgMzZoMXYxaC0xek0wIDM3aDF2MWgtMXpNMzkgMzdoMXYxaC0xek0wIDM4aDJ2MWgtMnpNMzggMzhoMnYxaC0yek0wIDM5aDN2MWgtM3pNMzcgMzloMnYxaC0yeiIvPjxwYXRoIGZpbGw9IiMwZTA3MTciIGQ9Ik04IDBoMnYxaC0yek0zMCAwaDF2MWgtMXpNNyAxaDJ2MWgtMnpNMzIgMWgydjFoLTJ6TTYgMmgxdjFoLTF6TTMzIDJoMXYxaC0xek0zNCAzaDF2MWgtMXpNNCA0aDJ2MWgtMnpNMzUgNGgydjFoLTJ6TTMgNWgydjFoLTJ6TTM2IDVoMXYxaC0xek0yMyA2aDF2MWgtMXpNMjcgNmgxdjFoLTF6TTM3IDZoMXYxaC0xek0xIDdoMnYxaC0yek0yNyA3aDJ2MWgtMnpNMzggN2gxdjFoLTF6TTEgOGgxdjFoLTF6TTI4IDhoMXYxaC0xek0zOCA4aDF2MWgtMXpNMCA5aDJ2MWgtMnpNMzkgOWgxdjFoLTF6TTAgMTBoMXYxaC0xek0xMSAxMGgxdjFoLTF6TTM5IDEwaDF2MWgtMXpNMzkgMTFoMXYxaC0xek02IDE2aDF2MWgtMXpNNiAxN2gxdjFoLTF6TTggMTloMXYxaC0xek0zMSAyOGgxdjFoLTF6TTM5IDMyaDF2MWgtMXpNMzkgMzNoMXYxaC0xek0wIDM0aDF2MWgtMXpNMzkgMzRoMXYxaC0xek0xMCAzNWgxdjFoLTF6TTI5IDM1aDF2MWgtMXpNMzkgMzVoMXYxaC0xek0xIDM2aDF2MWgtMXpNMTMgMzZoMXYxaC0xek0zOCAzNmgxdjFoLTF6TTEgMzdoMXYxaC0xek0xNSAzN2gzdjFoLTN6TTIyIDM3aDN2MWgtM3pNMzcgMzdoMXYxaC0xek0yIDM4aDJ2MWgtMnpNMzYgMzhoMnYxaC0yek0zNSAzOWgydjFoLTJ6Ii8+PHBhdGggZmlsbD0iIzEwMDkxYSIgZD0iTTEwIDBoMXYxaC0xek0yOSAwaDF2MWgtMXpNOSAxaDF2MWgtMXpNMzAgMWgydjFoLTJ6TTcgMmgydjFoLTJ6TTMyIDJoMXYxaC0xek02IDNoMXYxaC0xek0zMyAzaDF2MWgtMXpNNiA0aDF2MWgtMXpNMzQgNGgxdjFoLTF6TTUgNWgxdjFoLTF6TTE5IDVoM3YxaC0zek0zNSA1aDF2MWgtMXpNMyA2aDJ2MWgtMnpNMjYgNmgxdjFoLTF6TTI4IDZoMXYxaC0xek0zNiA2aDF2MWgtMXpNMyA3aDF2MWgtMXpNMzYgN2gydjFoLTJ6TTIgOGgxdjFoLTF6TTM3IDhoMXYxaC0xek0zNyA5aDJ2MWgtMnpNMSAxMGgxdjFoLTF6TTEyIDEwaDF2MWgtMXpNMjcgMTBoMXYxaC0xek0zOCAxMGgxdjFoLTF6TTAgMTFoMXYxaC0xek0zOCAxMWgxdjFoLTF6TTAgMTJoMXYxaC0xek0zOSAxMmgxdjFoLTF6TTkgMTNoMXYxaC0xek0xNiAxM2gxdjFoLTF6TTIzIDEzaDF2MWgtMXpNMzAgMTNoMXYxaC0xek0zOSAxM2gxdjFoLTF6TTMxIDE0aDF2MWgtMXpNNyAxNmgxdjFoLTF6TTIzIDE5aDF2MWgtMXpNMzAgMTloMnYxaC0yek04IDIwaDF2MWgtMXpNMTYgMjBoMXYxaC0xek0zMSAyMGgxdjFoLTF6TTggMjFoMXYxaC0xek0zMSAyMWgxdjFoLTF6TTggMjJoMXYxaC0xek0zMSAyMmgxdjFoLTF6TTkgMjNoMXYxaC0xek0zMCAyM2gxdjFoLTF6TTkgMjRoMnYxaC0yek0xNyAyNGgxdjFoLTF6TTIyIDI0aDF2MWgtMXpNMzAgMjRoMXYxaC0xek0xOSAyNWgydjFoLTJ6TTE1IDI3aDF2MWgtMXpNMjQgMjdoMXYxaC0xek0xMCAyOWgxdjFoLTF6TTE3IDMwaDF2MWgtMXpNMzMgMzBoMXYxaC0xek0zOSAzMGgxdjFoLTF6TTYgMzFoMXYxaC0xek0zMyAzMWgxdjFoLTF6TTM5IDMxaDF2MWgtMXpNMCAzMmgxdjFoLTF6TTEyIDMyaDF2MWgtMXpNMjYgMzJoMXYxaC0xek0wIDMzaDF2MWgtMXpNMzggMzNoMXYxaC0xek0xIDM0aDF2MWgtMXpNMzEgMzRoMXYxaC0xek0zOCAzNGgxdjFoLTF6TTEgMzVoMXYxaC0xek0xMSAzNWgxdjFoLTF6TTI4IDM1aDF2MWgtMXpNMzggMzVoMXYxaC0xek0yIDM2aDF2MWgtMXpNMTEgMzZoMXYxaC0xek0yOCAzNmgxdjFoLTF6TTM3IDM2aDF2MWgtMXpNMiAzN2gydjFoLTJ6TTE5IDM3aDJ2MWgtMnpNMzYgMzdoMXYxaC0xek00IDM4aDF2MWgtMXpNMzUgMzhoMXYxaC0xek00IDM5aDJ2MWgtMnpNMzQgMzloMXYxaC0xeiIvPjxwYXRoIGZpbGw9IiMxMzA4MjEiIGQ9Ik0xMSAwaDJ2MWgtMnpNMjYgMGgzdjFoLTN6TTEwIDFoMnYxaC0yek0yOCAxaDJ2MWgtMnpNOSAyaDF2MWgtMXpNMzAgMmgydjFoLTJ6TTcgM2gydjFoLTJ6TTMxIDNoMnYxaC0yek03IDRoMXYxaC0xek0zMiA0aDJ2MWgtMnpNNiA1aDF2MWgtMXpNMzMgNWgydjFoLTJ6TTUgNmgxdjFoLTF6TTE3IDZoMXYxaC0xek0zNCA2aDJ2MWgtMnpNNCA3aDF2MWgtMXpNMTUgN2gxdjFoLTF6TTM1IDdoMXYxaC0xek0zIDhoMnYxaC0yek0zNiA4aDF2MWgtMXpNMiA5aDJ2MWgtMnpNMzYgOWgxdjFoLTF6TTIgMTBoMXYxaC0xek0zNyAxMGgxdjFoLTF6TTEgMTFoMXYxaC0xek0zNyAxMWgxdjFoLTF6TTEgMTJoMXYxaC0xek0zOCAxMmgxdjFoLTF6TTAgMTNoMXYxaC0xek0zOCAxM2gxdjFoLTF6TTAgMTRoMXYxaC0xek0zOSAxNGgxdjFoLTF6TTAgMTVoMXYxaC0xek0zOSAxNWgxdjFoLTF6TTM5IDE2aDF2MWgtMXpNNSAxN2gxdjFoLTF6TTM0IDE3aDF2MWgtMXpNMzkgMTdoMXYxaC0xek01IDE4aDF2MWgtMXpNMzQgMThoMXYxaC0xek01IDE5aDF2MWgtMXpNMzQgMTloMXYxaC0xek01IDIwaDF2MWgtMXpNMzQgMjBoMXYxaC0xek0zOSAyMmgxdjFoLTF6TTMxIDIzaDF2MWgtMXpNMzkgMjNoMXYxaC0xek0zOSAyNGgxdjFoLTF6TTAgMjVoMXYxaC0xek0xOCAyNWgxdjFoLTF6TTIxIDI1aDF2MWgtMXpNMzkgMjVoMXYxaC0xek0wIDI2aDF2MWgtMXpNMzkgMjZoMXYxaC0xek0wIDI3aDF2MWgtMXpNMzkgMjdoMXYxaC0xek0wIDI4aDF2MWgtMXpNMzkgMjhoMXYxaC0xek0wIDI5aDF2MWgtMXpNNyAyOWgxdjFoLTF6TTI5IDI5aDF2MWgtMXpNMzIgMjloMXYxaC0xek0zOSAyOWgxdjFoLTF6TTAgMzBoMXYxaC0xek02IDMwaDF2MWgtMXpNMzggMzBoMXYxaC0xek0wIDMxaDF2MWgtMXpNNyAzMWgxdjFoLTF6TTMyIDMxaDF2MWgtMXpNMzggMzFoMXYxaC0xek0xIDMyaDF2MWgtMXpNMzggMzJoMXYxaC0xek0xIDMzaDF2MWgtMXpNMzcgMzNoMXYxaC0xek0yIDM0aDF2MWgtMXpNMzcgMzRoMXYxaC0xek0yIDM1aDF2MWgtMXpNMzYgMzVoMnYxaC0yek0zIDM2aDF2MWgtMXpNMTIgMzZoMXYxaC0xek0yNiAzNmgydjFoLTJ6TTM1IDM2aDJ2MWgtMnpNNCAzN2gxdjFoLTF6TTM0IDM3aDJ2MWgtMnpNNSAzOGgxdjFoLTF6TTM0IDM4aDF2MWgtMXpNNiAzOWgydjFoLTJ6TTMyIDM5aDJ2MWgtMnoiLz48cGF0aCBmaWxsPSIjMTgwOTI5IiBkPSJNMTMgMGgzdjFoLTN6TTI0IDBoMnYxaC0yek0xMiAxaDJ2MWgtMnpNMjYgMWgydjFoLTJ6TTEwIDJoMnYxaC0yek0yOCAyaDJ2MWgtMnpNOSAzaDJ2MWgtMnpNMzAgM2gxdjFoLTF6TTggNGgxdjFoLTF6TTMxIDRoMXYxaC0xek03IDVoMXYxaC0xek0zMiA1aDF2MWgtMXpNNiA2aDF2MWgtMXpNMzMgNmgxdjFoLTF6TTUgN2gxdjFoLTF6TTMzIDdoMnYxaC0yek01IDhoMXYxaC0xek0zNCA4aDJ2MWgtMnpNNCA5aDF2MWgtMXpNMzUgOWgxdjFoLTF6TTMgMTBoMnYxaC0yek0zNSAxMGgydjFoLTJ6TTIgMTFoMnYxaC0yek0zNiAxMWgxdjFoLTF6TTIgMTJoMXYxaC0xek0zNiAxMmgydjFoLTJ6TTEgMTNoMnYxaC0yek0zNyAxM2gxdjFoLTF6TTEgMTRoMXYxaC0xek0zNyAxNGgxdjFoLTF6TTEgMTVoMXYxaC0xek0zOCAxNWgxdjFoLTF6TTAgMTZoMnYxaC0yek0zOCAxNmgxdjFoLTF6TTAgMTdoMXYxaC0xek0zOCAxN2gxdjFoLTF6TTAgMThoMXYxaC0xek0zOCAxOGgxdjFoLTF6TTAgMTloMXYxaC0xek0zOCAxOWgydjFoLTJ6TTAgMjBoMXYxaC0xek0zOCAyMGgxdjFoLTF6TTAgMjFoMXYxaC0xek0zOCAyMWgxdjFoLTF6TTAgMjJoMXYxaC0xek0zOCAyMmgxdjFoLTF6TTAgMjNoMXYxaC0xek0zOCAyM2gxdjFoLTF6TTAgMjRoMnYxaC0yek0zOCAyNGgxdjFoLTF6TTEgMjVoMXYxaC0xek0zNyAyNWgydjFoLTJ6TTEgMjZoMXYxaC0xek0zNyAyNmgxdjFoLTF6TTEgMjdoMXYxaC0xek0zNyAyN2gydjFoLTJ6TTEgMjhoMXYxaC0xek0zNyAyOGgxdjFoLTF6TTEgMjloMXYxaC0xek04IDI5aDF2MWgtMXpNMzEgMjloMXYxaC0xek0zNyAyOWgxdjFoLTF6TTEgMzBoMXYxaC0xek0zNyAzMGgxdjFoLTF6TTEgMzFoMXYxaC0xek0zNyAzMWgxdjFoLTF6TTIgMzJoMXYxaC0xek0zNyAzMmgxdjFoLTF6TTIgMzNoMXYxaC0xek0zIDM0aDF2MWgtMXpNMzYgMzRoMXYxaC0xek0zIDM1aDF2MWgtMXpNMzUgMzVoMXYxaC0xek00IDM2aDF2MWgtMXpNMzQgMzZoMXYxaC0xek01IDM3aDF2MWgtMXpNMzMgMzdoMXYxaC0xek02IDM4aDJ2MWgtMnpNMzIgMzhoMXYxaC0xek04IDM5aDF2MWgtMXpNMzEgMzloMXYxaC0xeiIvPjxwYXRoIGZpbGw9IiMxZTA5MzQiIGQ9Ik0xNiAwaDN2MWgtM3pNMjEgMGgzdjFoLTN6TTE0IDFoMnYxaC0yek0yNCAxaDJ2MWgtMnpNMTIgMmgydjFoLTJ6TTI2IDJoMnYxaC0yek0xMSAzaDF2MWgtMXpNMjkgM2gxdjFoLTF6TTkgNGgydjFoLTJ6TTMwIDRoMXYxaC0xek04IDVoMnYxaC0yek0zMSA1aDF2MWgtMXpNNyA2aDJ2MWgtMnpNMzIgNmgxdjFoLTF6TTYgN2gydjFoLTJ6TTMyIDdoMXYxaC0xek02IDhoMXYxaC0xek0zMyA4aDF2MWgtMXpNNSA5aDF2MWgtMXpNMzQgOWgxdjFoLTF6TTUgMTBoMXYxaC0xek0zNCAxMGgxdjFoLTF6TTQgMTFoMXYxaC0xek0zNSAxMWgxdjFoLTF6TTMgMTJoMXYxaC0xek0zNSAxMmgxdjFoLTF6TTMgMTNoMXYxaC0xek0zNiAxM2gxdjFoLTF6TTIgMTRoMXYxaC0xek0zNiAxNGgxdjFoLTF6TTIgMTVoMXYxaC0xek0zNyAxNWgxdjFoLTF6TTM3IDE2aDF2MWgtMXpNMSAxN2gxdjFoLTF6TTEgMThoMXYxaC0xek0xIDE5aDF2MWgtMXpNMSAyMGgxdjFoLTF6TTEgMjFoMXYxaC0xek0zNyAyMWgxdjFoLTF6TTEgMjJoMXYxaC0xek0zNyAyMmgxdjFoLTF6TTEgMjNoMnYxaC0yek0zNyAyM2gxdjFoLTF6TTIgMjRoMXYxaC0xek0zNiAyNGgydjFoLTJ6TTIgMjVoMXYxaC0xek0zNiAyNWgxdjFoLTF6TTIgMjZoMXYxaC0xek0zNiAyNmgxdjFoLTF6TTIgMjdoMXYxaC0xek0zNiAyN2gxdjFoLTF6TTIgMjhoMXYxaC0xek0yOSAyOGgxdjFoLTF6TTM2IDI4aDF2MWgtMXpNMiAyOWgxdjFoLTF6TTIgMzBoMXYxaC0xek0yIDMxaDF2MWgtMXpNOSAzMmgxdjFoLTF6TTM2IDMyaDF2MWgtMXpNMyAzM2gxdjFoLTF6TTM2IDMzaDF2MWgtMXpNNCAzNGgxdjFoLTF6TTM1IDM0aDF2MWgtMXpNNCAzNWgxdjFoLTF6TTM0IDM1aDF2MWgtMXpNNSAzNmgxdjFoLTF6TTMzIDM2aDF2MWgtMXpNNiAzN2gydjFoLTJ6TTMyIDM3aDF2MWgtMXpNOCAzOGgxdjFoLTF6TTMxIDM4aDF2MWgtMXpNOSAzOWgxdjFoLTF6TTMwIDM5aDF2MWgtMXoiLz48cGF0aCBmaWxsPSIjMjQwYTQxIiBkPSJNMTkgMGgydjFoLTJ6TTE2IDFoMXYxaC0xek0yMyAxaDF2MWgtMXpNMTQgMmgxdjFoLTF6TTI1IDJoMXYxaC0xek0xMiAzaDJ2MWgtMnpNMjcgM2gydjFoLTJ6TTExIDRoMXYxaC0xek0xMCA1aDF2MWgtMXpNOSA2aDF2MWgtMXpNMzEgNmgxdjFoLTF6TTggN2gxdjFoLTF6TTcgOGgxdjFoLTF6TTI2IDhoMXYxaC0xek0zMiA4aDF2MWgtMXpNNiA5aDF2MWgtMXpNMzIgOWgydjFoLTJ6TTYgMTBoMXYxaC0xek0zMyAxMGgxdjFoLTF6TTUgMTFoMXYxaC0xek0zNCAxMWgxdjFoLTF6TTQgMTJoMXYxaC0xek0zNCAxMmgxdjFoLTF6TTQgMTNoMXYxaC0xek0zNSAxM2gxdjFoLTF6TTMgMTRoMXYxaC0xek0yIDE2aDF2MWgtMXpNMiAxN2gxdjFoLTF6TTM3IDE3aDF2MWgtMXpNMiAxOGgxdjFoLTF6TTM3IDE4aDF2MWgtMXpNMiAxOWgxdjFoLTF6TTM3IDE5aDF2MWgtMXpNMiAyMGgxdjFoLTF6TTM3IDIwaDF2MWgtMXpNMiAyMWgxdjFoLTF6TTIgMjJoMXYxaC0xek0zNiAyMmgxdjFoLTF6TTMgMjNoMXYxaC0xek0zNiAyM2gxdjFoLTF6TTMgMjRoMXYxaC0xek0zNSAyNGgxdjFoLTF6TTMgMjVoMnYxaC0yek0zNSAyNWgxdjFoLTF6TTMgMjZoMnYxaC0yek0zNSAyNmgxdjFoLTF6TTMgMjdoMnYxaC0yek0zNSAyN2gxdjFoLTF6TTMgMjhoMXYxaC0xek0xNSAyOGgxdjFoLTF6TTM1IDI4aDF2MWgtMXpNMyAyOWgxdjFoLTF6TTM2IDI5aDF2MWgtMXpNMyAzMGgxdjFoLTF6TTMyIDMwaDF2MWgtMXpNMzYgMzBoMXYxaC0xek0zIDMxaDF2MWgtMXpNMzYgMzFoMXYxaC0xek0zIDMyaDF2MWgtMXpNNCAzM2gxdjFoLTF6TTM1IDMzaDF2MWgtMXpNMzQgMzRoMXYxaC0xek01IDM1aDF2MWgtMXpNNiAzNmgxdjFoLTF6TTMxIDM3aDF2MWgtMXpNOSAzOGgxdjFoLTF6TTMwIDM4aDF2MWgtMXpNMTAgMzloMXYxaC0xek0yOCAzOWgydjFoLTJ6Ii8+PHBhdGggZmlsbD0iIzBlMDkxNSIgZD0iTTMxIDBoMXYxaC0xek0zNCAyaDF2MWgtMXpNNSAzaDF2MWgtMXpNMzUgM2gxdjFoLTF6TTE4IDRoMXYxaC0xek0yMSA0aDF2MWgtMXpNMTcgNWgydjFoLTJ6TTIyIDVoMXYxaC0xek0zNyA1aDF2MWgtMXpNMiA2aDF2MWgtMXpNMTUgNmgxdjFoLTF6TTI3IDhoMXYxaC0xek0yOCA5aDF2MWgtMXpNMTAgMTFoMXYxaC0xek0xOCAxMWgxdjFoLTF6TTIxIDExaDF2MWgtMXpNMjggMTFoMXYxaC0xek05IDEyaDJ2MWgtMnpNMTkgMTJoMnYxaC0yek0yOSAxMmgxdjFoLTF6TTggMTRoMXYxaC0xek0xMyAxNGgxdjFoLTF6TTcgMTVoMXYxaC0xek0zMiAxNWgxdjFoLTF6TTEwIDE2aDF2MWgtMXpNMjkgMTZoMXYxaC0xek0zMiAxNmgydjFoLTJ6TTEwIDE3aDF2MWgtMXpNMjkgMTdoMXYxaC0xek0zMyAxN2gxdjFoLTF6TTkgMThoMXYxaC0xek0zMCAxOGgxdjFoLTF6TTkgMTloMnYxaC0yek0yOSAxOWgxdjFoLTF6TTIzIDIwaDF2MWgtMXpNMTAgMjNoMXYxaC0xek0yOSAyM2gxdjFoLTF6TTI5IDI0aDF2MWgtMXpNMTAgMjVoMXYxaC0xek0yOSAyNWgxdjFoLTF6TTExIDI2aDF2MWgtMXpNMTMgMjZoMXYxaC0xek0yNiAyNmgxdjFoLTF6TTE3IDI4aDF2MWgtMXpNMjIgMjhoMXYxaC0xek0zMCAyOGgxdjFoLTF6TTE2IDI5aDJ2MWgtMnpNMjIgMjloMXYxaC0xek0xNiAzMGgxdjFoLTF6TTE4IDMwaDF2MWgtMXpNMjggMzBoMXYxaC0xek0yNCAzMmgxdjFoLTF6TTIxIDMzaDF2MWgtMXpNMjQgMzNoMXYxaC0xek0xMyAzNGgxdjFoLTF6TTE4IDM0aDF2MWgtMXpNMjEgMzRoMXYxaC0xek0yNCAzNGgxdjFoLTF6TTAgMzVoMXYxaC0xek0xMyAzNWgydjFoLTJ6TTE4IDM1aDF2MWgtMXpNMjEgMzVoMXYxaC0xek0yNCAzNWgydjFoLTJ6TTAgMzZoMXYxaC0xek0xNCAzNmgxdjFoLTF6TTE4IDM2aDF2MWgtMXpNMjEgMzZoMXYxaC0xek0yNCAzNmgydjFoLTJ6TTE4IDM3aDF2MWgtMXpNMjEgMzdoMXYxaC0xek0zOCAzN2gxdjFoLTF6TTMgMzloMXYxaC0xeiIvPjxwYXRoIGZpbGw9IiMzMTBhNWEiIGQ9Ik0xNyAxaDZ2MWgtNnpNMTUgMmgydjFoLTJ6TTIzIDJoMnYxaC0yek0xNCAzaDJ2MWgtMnpNMjQgM2gzdjFoLTN6TTEyIDRoMnYxaC0yek0xMSA1aDJ2MWgtMnpNMTAgNmgydjFoLTJ6TTkgN2gydjFoLTJ6TTMxIDdoMXYxaC0xek04IDhoMnYxaC0yek0zMSA4aDF2MWgtMXpNNyA5aDJ2MWgtMnpNMzEgOWgxdjFoLTF6TTcgMTBoMXYxaC0xek0zMiAxMGgxdjFoLTF6TTYgMTFoMXYxaC0xek0zMiAxMWgydjFoLTJ6TTUgMTJoMnYxaC0yek0zMyAxMmgxdjFoLTF6TTUgMTNoMXYxaC0xek0zNCAxM2gxdjFoLTF6TTQgMTRoMXYxaC0xek0zNSAxNGgxdjFoLTF6TTMgMTVoMXYxaC0xek0zNiAxNWgxdjFoLTF6TTMgMjJoMXYxaC0xek0zNSAyMmgxdjFoLTF6TTQgMjNoMXYxaC0xek03IDIzaDF2MWgtMXpNMzIgMjNoMXYxaC0xek0zNSAyM2gxdjFoLTF6TTQgMjRoMXYxaC0xek04IDI0aDF2MWgtMXpNMzEgMjRoMXYxaC0xek0zNCAyNGgxdjFoLTF6TTUgMjVoMXYxaC0xek05IDI1aDF2MWgtMXpNMzQgMjVoMXYxaC0xek01IDI2aDJ2MWgtMnpNMzMgMjZoMnYxaC0yek01IDI3aDF2MWgtMXpNMTAgMjdoMXYxaC0xek0yNiAyN2gxdjFoLTF6TTI5IDI3aDF2MWgtMXpNMzQgMjdoMXYxaC0xek00IDI4aDF2MWgtMXpNMTAgMzBoMXYxaC0xek0yOSAzMGgxdjFoLTF6TTggMzNoMXYxaC0xek0zMSAzM2gxdjFoLTF6TTUgMzRoMXYxaC0xek02IDM1aDF2MWgtMXpNMzMgMzVoMXYxaC0xek03IDM2aDF2MWgtMXpNMzIgMzZoMXYxaC0xek04IDM3aDF2MWgtMXpNMTEgMzloM3YxaC0zek0yNiAzOWgydjFoLTJ6Ii8+PHBhdGggZmlsbD0iIzU1MjA4YyIgZD0iTTE3IDJoMXYxaC0xek0yMiAyaDF2MWgtMXpNMTQgNGgxdjFoLTF6TTI0IDRoMnYxaC0yek0xMyA1aDF2MWgtMXpNMTIgNmgxdjFoLTF6TTExIDdoMXYxaC0xek0yMiA3aDF2MWgtMXpNMjYgN2gxdjFoLTF6TTEwIDhoMXYxaC0xek0yMyA4aDF2MWgtMXpNOSA5aDF2MWgtMXpNOCAxMGgxdjFoLTF6TTMxIDEwaDF2MWgtMXpNNyAxMWgxdjFoLTF6TTQgMTVoMXYxaC0xek0zNSAxNWgxdjFoLTF6TTMgMTZoMXYxaC0xek0zNiAxNmgxdjFoLTF6TTMgMTdoMXYxaC0xek0zNiAxN2gxdjFoLTF6TTMgMThoMXYxaC0xek02IDE4aDF2MWgtMXpNMzYgMThoMXYxaC0xek0zIDE5aDF2MWgtMXpNMTUgMTloMXYxaC0xek0yNCAxOWgydjFoLTJ6TTM2IDE5aDF2MWgtMXpNMyAyMGgxdjFoLTF6TTYgMjBoMXYxaC0xek0zMyAyMGgxdjFoLTF6TTM2IDIwaDF2MWgtMXpNNiAyMWgxdjFoLTF6TTMzIDIxaDF2MWgtMXpNNCAyMmgxdjFoLTF6TTYgMjJoMXYxaC0xek0zMyAyMmgxdjFoLTF6TTUgMjRoMXYxaC0xek02IDI1aDF2MWgtMXpNMzMgMjVoMXYxaC0xek0xMCAyNmgxdjFoLTF6TTI5IDI2aDF2MWgtMXpNNiAyN2gxdjFoLTF6TTExIDI3aDF2MWgtMXpNMjggMjdoMXYxaC0xek0zMyAyN2gxdjFoLTF6TTUgMjhoMXYxaC0xek0xMSAyOGgzdjFoLTN6TTI2IDI4aDN2MWgtM3pNMzQgMjhoMXYxaC0xek00IDI5aDF2MWgtMXpNMTQgMjloMnYxaC0yek0yNSAyOWgxdjFoLTF6TTE1IDMwaDF2MWgtMXpNMjQgMzBoMXYxaC0xek0zMCAzMGgydjFoLTJ6TTggMzFoMXYxaC0xek0zMSAzMWgxdjFoLTF6TTQgMzJoMXYxaC0xek04IDMyaDF2MWgtMXpNMzEgMzJoMXYxaC0xek0zNSAzMmgxdjFoLTF6TTUgMzNoMXYxaC0xek0zNCAzM2gxdjFoLTF6TTYgMzRoMXYxaC0xek0zMyAzNGgxdjFoLTF6TTcgMzVoMXYxaC0xek0zMiAzNWgxdjFoLTF6TTEwIDM4aDF2MWgtMXpNMTQgMzhoMXYxaC0xek0yOSAzOGgxdjFoLTF6Ii8+PHBhdGggZmlsbD0iI2NlOWZkZCIgZD0iTTE4IDJoNHYxaC00ek0xNCA1aDJ2MWgtMnpNMjQgNWgxdjFoLTF6TTEzIDZoMXYxaC0xek0xMiA3aDF2MWgtMXpNMTEgOGgxdjFoLTF6TTEwIDloMXYxaC0xek0xOCAxMGg0djFoLTR6TTE2IDExaDF2MWgtMXpNMjMgMTFoMXYxaC0xek0zMiAxMmgxdjFoLTF6TTUgMTVoMXYxaC0xek0zNCAxNWgxdjFoLTF6TTQgMTZoMXYxaC0xek0zNSAxNmgxdjFoLTF6TTQgMTdoMXYxaC0xek0xMyAxN2g2djFoLTZ6TTIxIDE3aDZ2MWgtNnpNMzUgMTdoMXYxaC0xek00IDE4aDF2MWgtMXpNMTIgMThoMXYxaC0xek0xOSAxOGgydjFoLTJ6TTI3IDE4aDF2MWgtMXpNMzUgMThoMXYxaC0xek00IDE5aDF2MWgtMXpNMTIgMTloMXYxaC0xek0xOSAxOWgydjFoLTJ6TTI3IDE5aDF2MWgtMXpNMzUgMTloMXYxaC0xek00IDIwaDF2MWgtMXpNMTIgMjBoMXYxaC0xek0xOSAyMGgydjFoLTJ6TTI3IDIwaDF2MWgtMXpNMzUgMjBoMXYxaC0xek0xNCAyMWgydjFoLTJ6TTI0IDIxaDJ2MWgtMnpNNSAyMmgxdjFoLTF6TTEzIDIyaDV2MWgtNXpNMjIgMjJoNXYxaC01ek0zNCAyMmgxdjFoLTF6TTUgMjNoMXYxaC0xek0zNCAyM2gxdjFoLTF6TTYgMjRoMXYxaC0xek0zMyAyNGgxdjFoLTF6TTggMjZoMXYxaC0xek0zMSAyNmgxdjFoLTF6TTMyIDI3aDF2MWgtMXpNMTYgMzFoMXYxaC0xek0xNiAzMmgxdjFoLTF6TTYgMzNoMnYxaC0yek0xNiAzM2gxdjFoLTF6TTIzIDMzaDF2MWgtMXpNMzIgMzNoMnYxaC0yek03IDM0aDF2MWgtMXpNMTYgMzRoMXYxaC0xek0yMyAzNGgxdjFoLTF6TTMyIDM0aDF2MWgtMXpNMTYgMzVoMXYxaC0xek0zMSAzNWgxdjFoLTF6TTExIDM4aDN2MWgtM3pNMjYgMzhoM3YxaC0zek0xNSAzOWgxMHYxaC0xMHoiLz48cGF0aCBmaWxsPSIjOWQ2MWIyIiBkPSJNMTYgM2gydjFoLTJ6TTIyIDNoMnYxaC0yek0xNSA0aDJ2MWgtMnpNMjMgNGgxdjFoLTF6TTI2IDRoMXYxaC0xek0xNiA1aDF2MWgtMXpNMjUgNWg0djFoLTR6TTI1IDZoMXYxaC0xek0yOSA2aDJ2MWgtMnpNMjkgN2gydjFoLTJ6TTI5IDhoMnYxaC0yek0yOSA5aDJ2MWgtMnpNOSAxMGgydjFoLTJ6TTI5IDEwaDJ2MWgtMnpNOCAxMWgydjFoLTJ6TTE1IDExaDF2MWgtMXpNMTcgMTFoMXYxaC0xek0yNCAxMWgxdjFoLTF6TTMwIDExaDJ2MWgtMnpNNyAxMmgxdjFoLTF6TTEzIDEyaDJ2MWgtMnpNMjUgMTJoMnYxaC0yek02IDEzaDF2MWgtMXpNMzMgMTNoMXYxaC0xek01IDE0aDJ2MWgtMnpNMzMgMTRoMnYxaC0yek0xMCAxNWgxdjFoLTF6TTI5IDE1aDF2MWgtMXpNOSAxNmgxdjFoLTF6TTMwIDE2aDF2MWgtMXpNNiAxOWgxdjFoLTF6TTMzIDE5aDF2MWgtMXpNMTQgMjBoMXYxaC0xek0yNCAyMGgydjFoLTJ6TTQgMjFoMXYxaC0xek0xMiAyMWgydjFoLTJ6TTE3IDIxaDZ2MWgtNnpNMjYgMjFoMnYxaC0yek0zNSAyMWgxdjFoLTF6TTE4IDIyaDF2MWgtMXpNMjEgMjJoMXYxaC0xek02IDIzaDF2MWgtMXpNMzMgMjNoMXYxaC0xek03IDI0aDF2MWgtMXpNMzIgMjRoMXYxaC0xek03IDI1aDJ2MWgtMnpNMzEgMjVoMnYxaC0yek03IDI2aDF2MWgtMXpNOSAyNmgxdjFoLTF6TTMwIDI2aDF2MWgtMXpNMzIgMjZoMXYxaC0xek03IDI3aDF2MWgtMXpNNiAyOGgydjFoLTJ6TTMyIDI4aDJ2MWgtMnpNNSAyOWgydjFoLTJ6TTMzIDI5aDJ2MWgtMnpNNCAzMGgydjFoLTJ6TTM0IDMwaDF2MWgtMXpNNCAzMWgydjFoLTJ6TTIyIDMxaDJ2MWgtMnpNMzQgMzFoMnYxaC0yek01IDMyaDF2MWgtMXpNMjIgMzJoMnYxaC0yek0zNCAzMmgxdjFoLTF6TTIyIDMzaDF2MWgtMXpNMjIgMzRoMXYxaC0xek04IDM1aDF2MWgtMXpNMjIgMzVoMnYxaC0yek04IDM2aDJ2MWgtMnpNMzAgMzZoMXYxaC0xek05IDM3aDJ2MWgtMnpNMjkgMzdoMnYxaC0yek0xNCAzOWgxdjFoLTF6TTI1IDM5aDF2MWgtMXoiLz48cGF0aCBmaWxsPSIjNDYyMzUyIiBkPSJNMTggM2g0djFoLTR6TTI5IDRoMXYxaC0xek0zMCA1aDF2MWgtMXpNMTcgN2gxdjFoLTF6TTI1IDdoMXYxaC0xek0xNiA4aDF2MWgtMXpNMjQgOGgxdjFoLTF6TTI0IDloMXYxaC0xek0xNiAxMmgxdjFoLTF6TTIzIDEyaDJ2MWgtMnpNMTEgMTNoMXYxaC0xek0yOCAxM2gxdjFoLTF6TTcgMTRoMXYxaC0xek0xNSAxNGgxdjFoLTF6TTE0IDE1aDJ2MWgtMnpNMjIgMTVoNHYxaC00ek0xNCAxNmgxdjFoLTF6TTE1IDE4aDJ2MWgtMnpNMjMgMThoM3YxaC0zek0xMyAxOWgxdjFoLTF6TTcgMjBoMXYxaC0xek0xMCAyMGgxdjFoLTF6TTI2IDIwaDF2MWgtMXpNMjkgMjBoMXYxaC0xek0zMiAyMGgxdjFoLTF6TTMgMjFoMXYxaC0xek0xMCAyMWgxdjFoLTF6TTI5IDIxaDF2MWgtMXpNMzYgMjFoMXYxaC0xek0xMiAyMmgxdjFoLTF6TTI3IDIyaDF2MWgtMXpNMTUgMjZoMXYxaC0xek0yNCAyNmgxdjFoLTF6TTEyIDI3aDJ2MWgtMnpNMTggMjdoNHYxaC00ek0yNyAyN2gxdjFoLTF6TTEzIDI5aDF2MWgtMXpNMTkgMjloMnYxaC0yek0yNCAyOWgxdjFoLTF6TTI2IDI5aDF2MWgtMXpNMzUgMjloMXYxaC0xek04IDMwaDJ2MWgtMnpNMTQgMzBoMXYxaC0xek0yMiAzMGgxdjFoLTF6TTI1IDMwaDF2MWgtMXpNNyAzMmgxdjFoLTF6TTE1IDMyaDF2MWgtMXpNMzIgMzJoMXYxaC0xek0xNSAzM2gxdjFoLTF6TTE1IDM0aDF2MWgtMXpNMTcgMzRoMXYxaC0xek0xNyAzNWgxdjFoLTF6Ii8+PHBhdGggZmlsbD0iIzgxNDg3ZCIgZD0iTTE3IDRoMXYxaC0xek0yMiA0aDF2MWgtMXpNMjcgNGgydjFoLTJ6TTIzIDVoMXYxaC0xek0yOSA1aDF2MWgtMXpNMjQgNmgxdjFoLTF6TTEyIDhoMXYxaC0xek0xMSA5aDF2MWgtMXpNMjIgMTBoMXYxaC0xek0yMiAxMWgxdjFoLTF6TTggMTJoMXYxaC0xek0zMSAxMmgxdjFoLTF6TTcgMTNoMXYxaC0xek0xMiAxM2gxdjFoLTF6TTI3IDEzaDF2MWgtMXpNMzIgMTNoMXYxaC0xek0xMSAxNGgydjFoLTJ6TTI3IDE0aDJ2MWgtMnpNMTEgMTVoMXYxaC0xek0yOCAxNWgxdjFoLTF6TTggMTZoMXYxaC0xek0xMyAxNmgxdjFoLTF6TTI2IDE2aDF2MWgtMXpNMzEgMTZoMXYxaC0xek03IDE3aDJ2MWgtMnpNMzEgMTdoMnYxaC0yek0xOCAxOGgxdjFoLTF6TTIxIDE4aDF2MWgtMXpNMTggMTloMXYxaC0xek0yMSAxOWgxdjFoLTF6TTE1IDIwaDF2MWgtMXpNMTggMjBoMXYxaC0xek0yMSAyMGgxdjFoLTF6TTUgMjFoMXYxaC0xek0xNiAyMWgxdjFoLTF6TTIzIDIxaDF2MWgtMXpNMzQgMjFoMXYxaC0xek0xNCAyNGgydjFoLTJ6TTI0IDI0aDJ2MWgtMnpNMTUgMjVoMnYxaC0yek0yMyAyNWgydjFoLTJ6TTE3IDI2aDZ2MWgtNnpNOCAyN2gxdjFoLTF6TTMxIDI3aDF2MWgtMXpNMzUgMzBoMXYxaC0xek0xMCAzNmgxdjFoLTF6TTE2IDM2aDF2MWgtMXpNMjkgMzZoMXYxaC0xek0zMSAzNmgxdjFoLTF6Ii8+PHBhdGggZmlsbD0iIzVhMzc2MiIgZD0iTTE0IDZoMXYxaC0xek0xMyA3aDF2MWgtMXpNMTggOWg0djFoLTR6TTE3IDEwaDF2MWgtMXpNMTUgMTJoMXYxaC0xek0xMyAxM2gydjFoLTJ6TTI1IDEzaDJ2MWgtMnpNMTAgMTRoMXYxaC0xek0xNiAxNGg3djFoLTd6TTI5IDE0aDF2MWgtMXpNOSAxNWgxdjFoLTF6TTE2IDE1aDZ2MWgtNnpNMzAgMTVoMXYxaC0xek0xOSAxNmgydjFoLTJ6TTE5IDE3aDJ2MWgtMnpNNyAxOGgxdjFoLTF6TTEzIDE4aDJ2MWgtMnpNMTcgMThoMXYxaC0xek0yMiAxOGgxdjFoLTF6TTI2IDE4aDF2MWgtMXpNMzIgMThoMnYxaC0yek03IDE5aDF2MWgtMXpNMTQgMTloMXYxaC0xek0zMiAxOWgxdjFoLTF6TTEzIDIwaDF2MWgtMXpNMTkgMjJoMnYxaC0yek0xMiAyM2gxNnYxaC0xNnpNMTMgMjRoMXYxaC0xek0xNiAyNGgxdjFoLTF6TTE4IDI0aDR2MWgtNHpNMjMgMjRoMXYxaC0xek0yNiAyNGgxdjFoLTF6TTE0IDI1aDF2MWgtMXpNMTcgMjVoMXYxaC0xek0yMiAyNWgxdjFoLTF6TTI1IDI1aDF2MWgtMXpNMTYgMjZoMXYxaC0xek0yMyAyNmgxdjFoLTF6TTkgMjdoMXYxaC0xek0zMCAyN2gxdjFoLTF6TTIzIDMwaDF2MWgtMXpNNiAzMmgxdjFoLTF6TTMzIDMyaDF2MWgtMXpNOSAzNWgxdjFoLTF6TTMwIDM1aDF2MWgtMXpNMjIgMzZoMnYxaC0yek0xMSAzN2gzdjFoLTN6TTI2IDM3aDN2MWgtM3pNMjUgMzhoMXYxaC0xeiIvPjxwYXRoIGZpbGw9IiMzMzE4NDciIGQ9Ik0xOCA2aDR2MWgtNHpNMTYgN2gxdjFoLTF6TTIzIDdoMXYxaC0xek0xNSA4aDF2MWgtMXpNMTcgOGgxdjFoLTF6TTIyIDhoMXYxaC0xek0xNSA5aDN2MWgtM3pNMjIgOWgydjFoLTJ6TTEyIDEyaDF2MWgtMXpNMjcgMTJoMXYxaC0xek04IDEzaDF2MWgtMXpNMzEgMTNoMXYxaC0xek0zMiAxNGgxdjFoLTF6TTYgMTVoMXYxaC0xek0zMyAxNWgxdjFoLTF6TTI1IDE2aDF2MWgtMXpNMjYgMTloMXYxaC0xek03IDIxaDF2MWgtMXpNMzIgMjFoMXYxaC0xek03IDIyaDF2MWgtMXpNMzIgMjJoMXYxaC0xek0zMCAyNWgxdjFoLTF6TTE3IDI3aDF2MWgtMXpNMjIgMjdoMXYxaC0xek0xNCAyOGgxdjFoLTF6TTI1IDI4aDF2MWgtMXpNNyAzMGgxdjFoLTF6TTkgMzFoMXYxaC0xek0xNSAzMWgxdjFoLTF6TTMwIDMxaDF2MWgtMXpNMTggMzJoM3YxaC0zek0xNyAzM2gxdjFoLTF6TTE5IDMzaDF2MWgtMXpNMTUgMzVoMXYxaC0xek0xNSAzOGgxMHYxaC0xMHoiLz48cGF0aCBmaWxsPSIjMTcwZDI0IiBkPSJNMjIgNmgxdjFoLTF6TTE0IDdoMXYxaC0xek0yNCA3aDF2MWgtMXpNMTQgOGgxdjFoLTF6TTEzIDloMXYxaC0xek0yNiA5aDF2MWgtMXpNMzAgMTJoMXYxaC0xek0xNSAxM2gxdjFoLTF6TTI0IDEzaDF2MWgtMXpNMjkgMTNoMXYxaC0xek0yNSAxNGgxdjFoLTF6TTM4IDE0aDF2MWgtMXpNMjYgMTVoMXYxaC0xek01IDE2aDF2MWgtMXpNMTUgMTZoM3YxaC0zek0yMiAxNmgzdjFoLTN6TTM0IDE2aDF2MWgtMXpNMTIgMTdoMXYxaC0xek0yNyAxN2gxdjFoLTF6TTM5IDE4aDF2MWgtMXpNMTYgMTloMnYxaC0yek0yMiAxOWgxdjFoLTF6TTM5IDIwaDF2MWgtMXpNMTEgMjFoMXYxaC0xek0yOCAyMWgxdjFoLTF6TTM5IDIxaDF2MWgtMXpNOCAyM2gxdjFoLTF6TTE0IDI2aDF2MWgtMXpNMzggMjZoMXYxaC0xek04IDI4aDF2MWgtMXpNMTAgMjhoMXYxaC0xek0yNCAyOGgxdjFoLTF6TTM4IDI4aDF2MWgtMXpNOSAyOWgxdjFoLTF6TTIzIDI5aDF2MWgtMXpNMzAgMjloMXYxaC0xek0zOCAyOWgxdjFoLTF6TTIxIDMwaDF2MWgtMXpNMTEgMzFoMXYxaC0xek0xOCAzMWgydjFoLTJ6TTIxIDMxaDF2MWgtMXpNMjcgMzFoMXYxaC0xek0yMSAzMmgxdjFoLTF6TTE4IDMzaDF2MWgtMXpNOSAzNGgxdjFoLTF6TTIwIDM0aDF2MWgtMXpNMzAgMzRoMXYxaC0xek0yMCAzNWgxdjFoLTF6TTE5IDM2aDJ2MWgtMnpNMzMgMzhoMXYxaC0xeiIvPjxwYXRoIGZpbGw9IiMyMTE2MmUiIGQ9Ik0xOCA3aDF2MWgtMXpNMjEgN2gxdjFoLTF6TTEzIDhoMXYxaC0xek0xNCAxMGgzdjFoLTN6TTI0IDEwaDJ2MWgtMnpNMTIgMTFoM3YxaC0zek0yNSAxMWgzdjFoLTN6TTExIDEyaDF2MWgtMXpNMTcgMTJoMXYxaC0xek0yMiAxMmgxdjFoLTF6TTE3IDEzaDZ2MWgtNnpNMTQgMTRoMXYxaC0xek0yMyAxNGgydjFoLTJ6TTMwIDE0aDF2MWgtMXpNOCAxNWgxdjFoLTF6TTEzIDE1aDF2MWgtMXpNMTggMTZoMXYxaC0xek0yMSAxNmgxdjFoLTF6TTggMThoMXYxaC0xek0xMSAxOGgxdjFoLTF6TTI4IDE4aDF2MWgtMXpNMzEgMThoMXYxaC0xek0xMSAxOWgxdjFoLTF6TTI4IDE5aDF2MWgtMXpNOSAyMGgxdjFoLTF6TTExIDIwaDF2MWgtMXpNMTcgMjBoMXYxaC0xek0yMiAyMGgxdjFoLTF6TTI4IDIwaDF2MWgtMXpNMzAgMjBoMXYxaC0xek05IDIxaDF2MWgtMXpNMzAgMjFoMXYxaC0xek05IDIyaDJ2MWgtMnpNMjkgMjJoMnYxaC0yek0xMiAyNGgxdjFoLTF6TTI3IDI0aDF2MWgtMXpNMTMgMjVoMXYxaC0xek0yNiAyNWgxdjFoLTF6TTI1IDI2aDF2MWgtMXpNMTYgMjdoMXYxaC0xek0yMyAyN2gxdjFoLTF6TTE4IDI4aDR2MWgtNHpNMTggMjloMXYxaC0xek0yMSAyOWgxdjFoLTF6TTE5IDMwaDJ2MWgtMnpNMTAgMzFoMXYxaC0xek0xNyAzMWgxdjFoLTF6TTI5IDMxaDF2MWgtMXpNMTcgMzJoMXYxaC0xek0zMCAzMmgxdjFoLTF6TTIwIDMzaDF2MWgtMXpNMTUgMzZoMXYxaC0xek0xNyAzNmgxdjFoLTF6TTE0IDM3aDF2MWgtMXpNMjUgMzdoMXYxaC0xeiIvPjxwYXRoIGZpbGw9IiMxZDExMmQiIGQ9Ik0xOSA3aDJ2MWgtMnpNMTggOGg0djFoLTR6TTI1IDhoMXYxaC0xek0xMiA5aDF2MWgtMXpNMTQgOWgxdjFoLTF6TTI1IDloMXYxaC0xek0xMyAxMGgxdjFoLTF6TTIzIDEwaDF2MWgtMXpNMjYgMTBoMXYxaC0xek0yOCAxMmgxdjFoLTF6TTEwIDEzaDF2MWgtMXpNOSAxNGgxdjFoLTF6TTMxIDE1aDF2MWgtMXpNOSAxN2gxdjFoLTF6TTMwIDE3aDF2MWgtMXpNMjAgMzFoMXYxaC0xek0yOCAzMWgxdjFoLTF6TTEwIDMyaDJ2MWgtMnpNMjcgMzJoM3YxaC0zek05IDMzaDR2MWgtNHpNMjYgMzNoNXYxaC01ek04IDM0aDF2MWgtMXpNMTAgMzRoM3YxaC0zek0xOSAzNGgxdjFoLTF6TTI2IDM0aDR2MWgtNHpNMTIgMzVoMXYxaC0xek0xOSAzNWgxdjFoLTF6TTI2IDM1aDJ2MWgtMnoiLz48L3N2Zz4=";

  return new ImageResponse(
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        flexDirection: "column",
        background:
          "linear-gradient(135deg, #09090b 0%, #0f0f14 60%, #12101a 100%)",
        fontFamily: "system-ui, -apple-system, sans-serif",
        position: "relative",
        overflow: "hidden",
      }}
    >
      {/* Glow blobs */}
      <div
        style={{
          position: "absolute",
          top: -120,
          left: -80,
          width: 500,
          height: 500,
          borderRadius: "50%",
          background:
            "radial-gradient(circle, rgba(99,102,241,0.18) 0%, transparent 70%)",
          display: "flex",
        }}
      />
      <div
        style={{
          position: "absolute",
          bottom: -100,
          right: -60,
          width: 450,
          height: 450,
          borderRadius: "50%",
          background:
            "radial-gradient(circle, rgba(52,211,153,0.12) 0%, transparent 70%)",
          display: "flex",
        }}
      />

      {/* Content */}
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          padding: "64px 80px",
          flex: 1,
          justifyContent: "space-between",
        }}
      >
        {/* Top row: logo + domain */}
        <div style={{ display: "flex", alignItems: "center", gap: 20 }}>
          {/* Logo box */}
          <div
            style={{
              width: 64,
              height: 64,
              borderRadius: 16,
              background: "rgba(255,255,255,0.06)",
              border: "1px solid rgba(255,255,255,0.12)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            { }
            <img
              src={logoUrl}
              width={64}
              height={64}
              alt="HomieHouse"
              style={{
                width: 64,
                height: 64,
                borderRadius: 14,
                objectFit: "cover",
              }}
            />
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
            <span
              style={{
                fontSize: 26,
                fontWeight: 700,
                color: "#fff",
                letterSpacing: "-0.02em",
              }}
            >
              HomieHouse
            </span>
            <span style={{ fontSize: 15, color: "rgba(255,255,255,0.4)" }}>
              homiehouse.app
            </span>
          </div>
        </div>

        {/* Hero text */}
        <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 8,
              background: "rgba(52,211,153,0.1)",
              border: "1px solid rgba(52,211,153,0.25)",
              borderRadius: 20,
              padding: "6px 16px",
            }}
          >
            <span
              style={{
                fontSize: 13,
                fontWeight: 700,
                color: "#34d399",
                letterSpacing: "0.05em",
                textTransform: "uppercase",
              }}
            >
              Your home for decentralized social
            </span>
          </div>
          <div
            style={{
              fontSize: 56,
              fontWeight: 800,
              color: "#fff",
              lineHeight: 1.1,
              letterSpacing: "-0.03em",
              display: "flex",
              flexDirection: "column",
            }}
          >
            Learn, cast, and connect.
          </div>
          <div
            style={{
              fontSize: 22,
              color: "rgba(255,255,255,0.5)",
              lineHeight: 1.5,
              maxWidth: 640,
            }}
          >
            Turn conversations into personalized lessons, plain English answers,
            and ideas you can build with.
          </div>
        </div>

        {/* Feature pills */}
        <div style={{ display: "flex", gap: 12 }}>
          {[
            {
              emoji: "📚",
              label: "Learning Hub",
              color: "#34d399",
              bg: "rgba(52,211,153,0.1)",
              border: "rgba(52,211,153,0.25)",
            },
            {
              emoji: "📡",
              label: "Social Feed",
              color: "#818cf8",
              bg: "rgba(99,102,241,0.1)",
              border: "rgba(99,102,241,0.25)",
            },
            {
              emoji: "🤖",
              label: "Ask Homie AI",
              color: "#f59e0b",
              bg: "rgba(245,158,11,0.1)",
              border: "rgba(245,158,11,0.25)",
            },
            {
              emoji: "📝",
              label: "Notes",
              color: "#fb923c",
              bg: "rgba(251,146,60,0.1)",
              border: "rgba(251,146,60,0.25)",
            },
          ].map(({ emoji, label, color, bg, border }) => (
            <div
              key={label}
              style={{
                display: "flex",
                alignItems: "center",
                gap: 8,
                padding: "10px 18px",
                borderRadius: 12,
                background: bg,
                border: `1px solid ${border}`,
              }}
            >
              <span style={{ fontSize: 18 }}>{emoji}</span>
              <span style={{ fontSize: 15, fontWeight: 600, color }}>
                {label}
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>,
    {
      width: 1200,
      height: 630,
    },
  );
}
