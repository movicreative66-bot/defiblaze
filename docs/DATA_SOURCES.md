# Fuentes de datos

Cada endpoint, dirección de contrato o campo de API que use el sitio tiene que estar acá, con el link a la fuente oficial donde se verificó y la fecha de verificación. Si algo no está en esta lista, no está verificado.

> **Estado: Fase 2 completa (2026-12-11).** Todos los datos del sitio son reales. Pendientes: permiso de DefiLlama para uso comercial y el puente de X Layer (ver al final).

## UNI — mecanismo de quema

### Cómo funciona (verificado 2026-12-11)

- Las tarifas de protocolo de cada cadena se acumulan en un contrato **TokenJar** por cadena. Cualquiera puede llamar a `release()` en el **Releaser** (en Ethereum se llama **Firepit**): quema una cantidad fija de UNI (`threshold()`) y se lleva los activos del TokenJar.
  Fuente: [Protocol Fee — Overview](https://developers.uniswap.org/docs/protocols/protocol-fee/overview)
- **La quema siempre ocurre en Ethereum.** En las otras cadenas el Releaser cobra el UNI y lo envía por puente a mainnet para quemarlo:
  - OP Stack: `OptimismBridgedResourceFirepit` (puente canónico, después del período de desafío);
  - Arbitrum One: `ArbitrumBridgedResourceFirepit`; cadenas Arbitrum Orbit (Robinhood Chain): `ArbitrumOrbitResourceFirepit`;
  - Polygon, BNB Chain y Arc: `WormholeReleaser` (Wormhole Native Token Transfer).
  Fuente: [Protocol Fee — Deployments](https://developers.uniswap.org/docs/protocols/protocol-fee/deployments)
- **Dirección de quema:** `0x000000000000000000000000000000000000dEaD`.
  Verificado on-chain: en la tx de `release()` [`0x103e62cd…b576`](https://eth.blockscout.com/tx/0x103e62cd94fc5ea4ad2923a806c7ca6c898bc96460b94d875e1deca96460b576) (bloque 24,118,659) el UNI va del que llama a `0x…dEaD` (4,000 UNI, el threshold en ese momento). El contrato Firepit está verificado en Blockscout con ese nombre.

- **Umbral actual:** `threshold()` del Firepit = **4,000 UNI** (leído on-chain 2026-12-11, bloque 26,604,451). Las cadenas que llegan por puente queman de a 2,000 UNI.
- **Evento de liberación:** el Firepit emite `Released(uint256 indexed nonce, address indexed recipient, address[] assets)` (topic0 `0x0143172f…6c38`), visto en la tx `0x103e62cd…b576`.

### Cómo se atribuye cada quema a su cadena (indexador)

Todas las quemas son `Transfer` de UNI hacia `0x…dEaD` en Ethereum, desde el bloque **24,106,378** (ejecución de UNIfication). Las 28 transferencias anteriores a esa dirección (≈ 49.6K UNI, 2020–2025) no son parte del mecanismo y no se cuentan.

| Si en Ethereum el UNI llega desde… | Cadena |
|---|---|
| El Governance Timelock, en la tx de UNIfication | quema única (`one_time`) |
| El puente canónico L1 de una cadena (tabla de abajo) | esa cadena |
| El NTT Manager de Wormhole | según `emitterChainId` del evento `ReceivedMessage(bytes32 digest, uint16 emitterChainId, bytes32 emitterAddress, uint64 sequence)` que emite el transceiver en la misma tx |
| Una tx que emite `Released` del Firepit | Ethereum |
| Cualquier otro caso | sin atribuir: no se cuenta, queda en `indexer_state.json` |

Puentes canónicos en Ethereum (verificados 2026-12-11):

| Cadena | Contrato | Dirección | Fuente |
|---|---|---|---|
| Base | L1StandardBridge | `0x3154Cf16ccdb4C6d922629664174b904d80F2C35` | [Base contracts](https://docs.base.org/base-chain/network-information/base-contracts) |
| OP Mainnet | L1StandardBridgeProxy | `0x99C9fc46f92E8a1c0deC1b1747d010903E884bE1` | [superchain-registry op.toml](https://github.com/ethereum-optimism/superchain-registry/blob/main/superchain/configs/mainnet/op.toml) |
| Unichain | L1StandardBridgeProxy | `0x81014F44b0a345033bB2b3B21C7a1A308B35fEeA` | [unichain.toml](https://github.com/ethereum-optimism/superchain-registry/blob/main/superchain/configs/mainnet/unichain.toml) |
| World Chain | L1StandardBridgeProxy | `0x470458C91978D2d929704489Ad730DC3E3001113` | [worldchain.toml](https://github.com/ethereum-optimism/superchain-registry/blob/main/superchain/configs/mainnet/worldchain.toml) |
| Soneium | L1StandardBridgeProxy | `0xeb9bf100225c214Efc3E7C651ebbaDcF85177607` | [soneium.toml](https://github.com/ethereum-optimism/superchain-registry/blob/main/superchain/configs/mainnet/soneium.toml) |
| Zora | L1StandardBridgeProxy | `0x3e2Ea9B92B7E48A52296fD261dc26fd995284631` | [zora.toml](https://github.com/ethereum-optimism/superchain-registry/blob/main/superchain/configs/mainnet/zora.toml) |
| Celo | L1StandardBridgeProxy | `0x9C4955b92F34148dbcfDCD82e9c9eCe5CF2badfe` | [celo.toml](https://github.com/ethereum-optimism/superchain-registry/blob/main/superchain/configs/mainnet/celo.toml) |
| Arbitrum One | L1 ERC20 Gateway | `0xa3A7B6F88361F48403514059F1F16C8E78d60EeC` | [Arbitrum contract addresses](https://docs.arbitrum.io/for-devs/useful-addresses) |
| Robinhood Chain | L1 ERC20 Gateway | `0x85001CC4867C5e1C22dA4B79BB8852B9e2a06da0` | [Robinhood Chain protocol contracts](https://docs.robinhood.com/chain/protocol-contracts) |

Wormhole (Polygon, BNB Chain, Arc): NTT Manager `0x6569925Aac77D6B8Bb085F31F9828ff80D5a0c44` y transceiver `0x7597C40Fd3df66b750C14ad4D90524e247499011` (deployments de Uniswap). Chain ids de Wormhole: Polygon = 5, BSC = 4, Arc = 71 ([wormhole sdk/vaa/structs.go](https://github.com/wormhole-foundation/wormhole/blob/main/sdk/vaa/structs.go)). Verificado on-chain en las tx `0x3173e375…f2b9` y `0x80d6297c…6cc`.

### Cómo se leen los datos on-chain

- **Alchemy** (`ALCHEMY_API_KEY`), endpoint `https://eth-mainnet.g.alchemy.com/v2/<key>`.
  - Las transferencias se leen con `alchemy_getAssetTransfers` (`toAddress` = burn, `contractAddresses` = UNI, `category: ["erc20"]`, `withMetadata: true`), en tramos de 250,000 bloques y páginas de 1,000. Devuelve `uniqueId` (`<tx>:log:<índice>`), valor crudo y `metadata.blockTimestamp`.
  - Por qué no `eth_getLogs`: el plan Free lo limita a **10 bloques** por llamada (probado: "Under the Free tier plan, you can make eth_getLogs requests with up to a 10 block range"). Un backfill serían ~250,000 llamadas.
  - Los recibos (`eth_getTransactionReceipt`) se piden solo para las tx que no vienen de un puente, para ver los eventos `Released` / `ReceivedMessage`.
  - Se indexa hasta el último bloque `finalized`, así una reorganización nunca cambia datos ya guardados.
- **Respaldo: Blockscout**, `getLogs` compatible con Etherscan (`https://api.blockscout.com/v2/api?chain_id=1&…&apikey=<key>`, o `eth.blockscout.com/api` sin clave, con límite de pedidos). Páginas de 1,000.
- `burn_events.json` guarda cada quema atribuida (sin duplicados, por `<tx>:<log>`); `burns_daily.json` se deriva de ahí y solo incluye días UTC cerrados.

### Contratos en Ethereum (chain id 1)

Fuente: [Protocol Fee — Deployments](https://developers.uniswap.org/docs/protocols/protocol-fee/deployments) (leído 2026-12-11).

| Contrato | Dirección |
|---|---|
| UNI | `0x1f9840a85d5aF5bf1D1762F925BDADdC4201F984` |
| TokenJar | `0xf38521f130fcCF29dB1961597bc5d2B60F995f85` |
| Firepit (Releaser) | `0x0D5Cd355e2aBEB8fb1552F56c965B867346d6721` |
| nttManager (Wormhole) | `0x6569925Aac77D6B8Bb085F31F9828ff80D5a0c44` |
| Governance Timelock | `0x1a9c8182c09f50c8318d769245bea52c32be35bc` |
| GovernorBravo | `0x408ED6354d4973f66138C91495F2f2FCbd8724C3` |

### TokenJar y Releaser en las otras cadenas

Misma fuente. Solo se usan para atribuir cada quema a su cadena de origen; el UNI se quema en Ethereum.

| Cadena (chain id) | TokenJar | Releaser |
|---|---|---|
| Base (8453) | `0x9bD25e67bF390437C8fAF480AC735a27BcF6168c` | `0xFf77c0ED0B6b13A20446969107E5867abc46f53a` |
| OP Mainnet (10) | `0xb13285DF724ea75f3f1E9912010B7e491dCd5EE3` | `0x94460443Ca27FFC1baeCa61165fde18346C91AbD` |
| Arbitrum One (42161) | `0x95E337C5B155385945D407f5396387D0c2a3A263` | `0xB8018422bcE25D82E70cB98FdA96a4f502D89427` |
| Unichain (130) | `0xD576BDF6b560079a4c204f7644e556DbB19140b5` | `0xe0A780E9105aC10Ee304448224Eb4A2b11A77eeB` |
| Polygon (137) | `0xc6Ae6373CEcc9e595A6C8b9fe581925a8c84f70A` | `0xa59FfbB55D91Fc32b44A06F0b9cc6036a4afbcE2` |
| BNB Chain (56) | `0xc6Ae6373CEcc9e595A6C8b9fe581925a8c84f70A` | `0xa59FfbB55D91Fc32b44A06F0b9cc6036a4afbcE2` |
| Robinhood Chain (4663) | `0x2aC03e14Cfe755426DaAEe0a4994184Ce81482F8` | `0x7a8f74C2585F84c781F951B7f2FF21337D5b630b` |
| Celo (42220) | `0x190c22c5085640D1cB60CeC88a4F736Acb59bb6B` | `0x2758FbaA228D7d3c41dD139F47dab1a27bF9bc25` |
| World Chain (480) | `0xbDb82c2dE7D8748A3e499e771604ef8ef8544918` | `0x455e844D286631566cF98D6cb2996149734618C6` |
| Soneium (1868) | `0x85aeb792b94a9d79741002FC871423Ec5dAD29e9` | `0xc9CC50A75cE2a5f88fa77B43e3b050480c731b6e` |
| Zora (7777777) | `0x4753C137002D802f45302b118E265c41140e73C2` | `0x2f98eD4D04e633169FbC941BFCc54E785853b143` |
| X Layer (196) | `0x8Dd8B6D56e4a4A158EDbBfE7f2f703B8FFC1a754` | `0xe122E231cb52aea99690963Fd73E91e33E97468f` |
| Arc (5042) | `0xfd39ac616e630e9db03EFB2c9a4Fe63eDB949233` | `0xe1Adf3f130Abf616a7aB04AEeBf8D0470F6B6a16` |

### Hitos (verificados on-chain 2026-12-11)

| Hito | Fecha (UTC) | Prueba |
|---|---|---|
| UNIfication ejecutada: fee switch y quema única de 100M UNI | 2025-12-27 20:33 | tx [`0x091f0083…2c1e`](https://eth.blockscout.com/tx/0x091f0083242a777d55821c1189e568d6d033d9da501b75087dc736fa143d2c1e), bloque 24,106,378, `execute` en GovernorBravo. El UNI sale del Timelock hacia `0x…dEaD`. |
| Propuesta 100 "Activate v4 Protocol Fees (Part 1/2)" | 2026-07-27 07:31 | [Propuesta 100](https://vote.uniswapfoundation.org/proposals/100) (estado EXECUTED); tx [`0x451b7fd0…4604`](https://eth.blockscout.com/tx/0x451b7fd02b38fbd8cf8ed52cbaf6c87c12322fe078f08e5f3b26b059266e4604), bloque 25,622,665 |

## Mercado y protocolo — DefiLlama (API gratuita, sin clave)

Verificado llamando a la API el 2026-12-11. Documentación: [api-docs.defillama.com](https://api-docs.defillama.com/).

| Dato | Endpoint | Campo |
|---|---|---|
| Tarifas de intercambio diarias | `https://api.llama.fi/summary/fees/uniswap?dataType=dailyFees` | `totalDataChart` `[[unixDíaUTC, usd], …]` |
| Tarifas de protocolo diarias (lo que financia la quema) | `https://api.llama.fi/summary/fees/uniswap?dataType=dailyRevenue` | `totalDataChart`. `dailyHoldersRevenue` da los mismos valores; el primer día distinto de 0 es 2025-12-29. |
| Volumen diario y por cadena | `https://api.llama.fi/summary/dexs/uniswap` | `totalDataChart`, `totalDataChartBreakdown` `[[día, {cadena: {versión: usd}}], …]` |
| TVL histórico | `https://api.llama.fi/protocol/uniswap` | `tvl` `[{date, totalLiquidityUSD}, …]` |
| Precio UNI actual | `https://coins.llama.fi/prices/current/coingecko:uniswap` | `coins["coingecko:uniswap"].price` |
| Precio UNI histórico | `https://coins.llama.fi/chart/coingecko:uniswap?start=…&span=…&period=1d` | `coins["coingecko:uniswap"].prices` |

Notas:
- Las series diarias usan el **inicio del día UTC** como marca de tiempo. La última entrada es el día en curso, sin cerrar: se descarta. `total24h` es el último día cerrado.
- Con esto, "tarifas de protocolo 24h" al 2026-12-10 (día cerrado 2026-12-09) da **$218,406**, igual al ≈ $218K de DefiBurn.
- El precio de cierre del día D es el punto de `coins.llama.fi/chart` más cercano a las 00:00 UTC del día D+1. La API devuelve como máximo 500 puntos por llamada, así que se pagina.
- `Volumen 24h`, `Tarifas 24h` y `Tarifas de protocolo 24h` = último día UTC cerrado, comparado con el anterior.

## Mercado — CoinMarketCap (plan Basic, `CMC_API_KEY`)

Verificado con una llamada real el 2026-12-11.

- Endpoint: `https://pro-api.coinmarketcap.com/v3/cryptocurrency/quotes/latest?id=7083`, cabecera `X-CMC_PRO_API_KEY`. Referencia: [CMC API — cryptocurrency](https://coinmarketcap.com/api/documentation/pro-api-reference/cryptocurrency).
- `7083` = Uniswap (UNI): confirmado en la respuesta (`"name": "Uniswap"`, `token_address` = UNI) y en [coinmarketcap.com/currencies/uniswap](https://coinmarketcap.com/currencies/uniswap/).
- Forma de la respuesta v3: `data` es una lista; cada moneda tiene `circulating_supply` y `quote` es una **lista** de monedas con `symbol` (se usa `"USD"`): `price`, `market_cap`, `percent_change_24h`, `last_updated`.
- CMC no da la variación 24h de la capitalización: se usa la del precio (el supply circulante casi no cambia en 24h).
- Respaldo si CMC falla: `mcap` de `api.llama.fi/protocol/uniswap` (supply = mcap ÷ precio). `market.json` guarda el método usado en `marketCapMethod`.

## HYPE (Hyperliquid) — API oficial `info` (gratis, sin clave)

Verificado llamando a la API el 2026-12-11. Endpoint único: `POST https://api.hyperliquid.xyz/info` con cuerpo JSON `{"type": …}`. Documentación: [Info endpoint](https://hyperliquid.gitbook.io/hyperliquid-docs/for-developers/api/info-endpoint). Script: `scripts/fetch-hyperliquid.ts` (`npm run fetch:hyperliquid -- hype`).

| Dato | `type` | Campos usados |
|---|---|---|
| Supply, precio y variación 24h | `tokenDetails` con `tokenId` `0x0d01dc56dcaaca66ad901c959b4011ec` | `maxSupply` (1.000M), `totalSupply`, `circulatingSupply`, `midPx` (precio), `prevDayPx` (variación 24h) |
| Saldo del Assistance Fund | `spotClearinghouseState` con `user` `0xfefefefefefefefefefefefefefefefefefefefe` | `balances[coin = "HYPE"].total` |
| Compras del fondo (la quema diaria) | `userFillsByTime` con `user` = fondo, `aggregateByTime: true` | `coin` (`"@107"` = par spot HYPE/USDC), `side` (`"B"`), `sz`, `px`, `time`, `oid` |
| Volumen 24h oficial | `metaAndAssetCtxs` (perps) y `spotMetaAndAssetCtxs` (spot) | `dayNtlVlm` de cada mercado, sumado |
| Desbloqueos: salidas de la billetera | `userNonFundingLedgerUpdates` con `user` = billetera | `delta.type` `spotTransfer` / `send` con `token` HYPE y `user` = billetera (salientes), `amount`, `destination`, `time` |
| Desbloqueos: saldo aún bloqueado | `delegatorSummary` + `spotClearinghouseState` de la billetera | `delegated + undelegated + totalPendingWithdrawal` + saldo spot HYPE |

### Cómo se calcula la quema

- Los validadores tratan los HYPE del Assistance Fund como quemados (el fondo no tiene clave privada utilizable). Además, el gas de HyperEVM/HyperCore destruye HYPE: `maxSupply − totalSupply`.
- **Quema diaria** = HYPE que el fondo compró ese día UTC (suma de `sz` de sus compras en `@107`). Es exacta, operación por operación.
- La API solo devuelve las **10.000 operaciones más recientes** del fondo (≈ 2 semanas). Por eso la medición diaria empieza el **2026-11-29** (`measuredFrom` en `hyperliquid_state.json`), y desde entonces se acumula en cada corrida. Si el workflow deja de correr más de ~2 semanas, queda un hueco (`gaps`), que no se rellena con datos inventados.
- **Total quemado** = saldo del fondo + gas. Todo lo anterior a `measuredFrom` va en una fila única «Saldo previo + gas», así el total es exacto aunque falte el detalle diario.
- «Quemado este año» y la proyección anual se cuentan **desde `measuredFrom`** y lo dicen en pantalla. La proyección promedia los días medidos (hasta 30).
- No se usa `dailyHoldersRevenue` de DefiLlama para estimar la quema: no coincide con las compras reales (ej. 2026-12-09: compras $2,28M vs DefiLlama $3,32M).

### Calendario de desbloqueos

- Hyperliquid no publica un calendario oficial, y los trackers públicos se contradicen. El dueño eligió medirlo on-chain (2026-12-11).
- Billetera: `0x43e9abea1910387c4292bca4b94de81462f8a251`. Recibió exactamente **238.000.000 HYPE** en el génesis (`spotGenesis`, 2024-11-29), igual al 23,8% asignado a contribuidores principales. The Block informó sus retiros de staking mensuales como pagos de Hyperliquid Labs.
- Patrón observado: retira staking alrededor del día 4–5 de cada mes y distribuye por `spotTransfer` alrededor del día 6.
- **Medido**: salidas de HYPE de la billetera sumadas por mes UTC.
- **Estimado** (próximos 6 meses): fecha = día del mes mediano de los últimos 6 desbloqueos; monto = mínimo / mediana / máximo de esos 6. Se muestra siempre como «estimado», nunca como dato.

### HYPE en DefiLlama

| Dato | Endpoint | Campo |
|---|---|---|
| Tarifas e ingresos diarios | `https://api.llama.fi/summary/fees/hyperliquid?dataType=dailyFees` / `dailyRevenue` | `totalDataChart` (desde 2024-12-23) |
| TVL | `https://api.llama.fi/protocol/hyperliquid` | `tvl` |
| Precio histórico | `https://coins.llama.fi/chart/coingecko:hyperliquid` | `coins["coingecko:hyperliquid"].prices` |

- `https://api.llama.fi/summary/derivatives/hyperliquid` responde **402 (pago)**: no se usa. El volumen de perps viene de la API oficial (`dayNtlVlm`): el primer snapshot del día (00:00–03:00 UTC) se guarda en `volumeSnapshots`, así el historial de volumen se arma desde ahora hacia adelante.
- `https://stats-data.hyperliquid.xyz` responde 403: no se usa.
- Capitalización = precio × `circulatingSupply` oficial (`marketCapMethod: "official_supply"`).

## PUMP (Pump.fun) — Solana + DefiLlama + CoinMarketCap

Verificado el 2026-12-11 en la [página oficial del token](https://pump.fun/pump-token) y llamando a Solana RPC. Scripts: `scripts/fetch-market.ts` (`npm run fetch:market -- pump`) y `scripts/fetch-solana-burns.ts` (`npm run fetch:solana-burns -- pump`).

### Mecanismo

- Desde el 28 abr 2026, el 50% de los ingresos netos de Pump.fun compra PUMP en el mercado abierto y lo quema. Ese día también quemó de una vez lo recomprado antes (≈ $370M, [The Block](https://www.theblock.co/post/399288/pump-fun-burns-370-million-pump)).
- Mint: `pumpCmXqMfrsAkQ5r49WcJnRayYRqmXz6ae8H7H9Dfn` (Token-2022, 6 decimales). `getAccountInfo` (jsonParsed) muestra `mintAuthority: null`: no se puede emitir más, así que el supply solo baja quemando.
- Billeteras de quema publicadas en la página oficial ("Direcciones de quema"): `2ifjKjqtETDeHXKsrRxeKWUuwUtXxNS4HepT6eftj6Qz` y `78hoB7emUo7zF5kdNf9TFxzpLRKCy8Jgft5cu69Byuax`. Queman con `burnChecked` desde sus cuentas de PUMP `7rGfGqbxRH5GaVW7q3FoELfJ2qYF4wqKRtgmKysD7Zuu` y `78TsNCAkm7iZvsjN3Df1pevrkymCGbP8xeMsVrPHJK4Z` (vistas en transacciones reales).

### Solana JSON-RPC ([docs](https://solana.com/docs/rpc))

| Dato | Método | Campos usados |
|---|---|---|
| Total quemado | `getTokenSupply` del mint | `value.amount` (crudo). Quemado = 1.000.000.000.000 − supply |
| Transacciones de cada cuenta de quema | `getSignaturesForAddress` (paginado con `before` / `until`) | `signature`, `blockTime`, `err` |
| Quemas | `getTransaction` (`jsonParsed`, `maxSupportedTransactionVersion: 1`) | instrucciones (y las internas) con `parsed.type` `burn`/`burnChecked`, `info.mint` = PUMP, `info.account` = cuenta de quema, `info.tokenAmount.amount` (o `info.amount`) |

- Endpoint: el de Alchemy (`solana-mainnet.g.alchemy.com`, misma `ALCHEMY_API_KEY`) cuando la app tiene Solana activado; si no, el público `api.mainnet-beta.solana.com`, que limita la frecuencia, así que se lee de a una transacción con pausa.
- La billetera principal hace ≈ 1.500 transacciones por día en su cuenta de PUMP (casi todas compras) y ≈ 1 de cada 80 es una quema. Hay que leerlas todas: cada corrida sigue desde la última firma leída y tiene un tiempo máximo; si no termina, la siguiente recupera. Un día recibe su fila recién cuando las dos cuentas se leyeron más allá de su final.
- Control (2026-12-11, con Alchemy): 10 dic UTC = 193,9M PUMP en 208 quemas, contra 198M en la tabla oficial (−2,1%; la página oficial no aclara su zona horaria).
- La medición diaria empieza el **2026-12-10**. Todo lo anterior (incluida la quema única de abril) es la fila «Quemas anteriores» = quemado total − quemas medidas, así el total es exacto.

### DefiLlama y CoinMarketCap

| Dato | Endpoint | Campo |
|---|---|---|
| Tarifas, ingresos | `https://api.llama.fi/summary/fees/pump?dataType=dailyFees` / `dailyRevenue` | `totalDataChart` (desde 2024-01-03) |
| Recompras en USD por día | `https://api.llama.fi/summary/fees/pump?dataType=dailyHoldersRevenue` | `totalDataChart` (desde 2025-01-01) |
| Volumen y volumen por cadena | `https://api.llama.fi/summary/dexs/pump` | `totalDataChart`, `totalDataChartBreakdown` |
| TVL | `https://api.llama.fi/protocol/pump` | `tvl` |
| Precio | `https://coins.llama.fi/…/coingecko:pump-fun` | `price` |
| Capitalización y supply circulante | CMC `quotes/latest?id=36507` | id 36507 = "Pump.fun", `token_address` = el mint, confirmado con `v1/cryptocurrency/map?symbol=PUMP` |

- `pump` es el protocolo padre de DefiLlama (pump.fun, PumpSwap, Terminal, app, perps).
- Recompras DefiLlama vs tabla oficial de pump.fun: 8 dic $439,6K vs $444K, 9 dic $456,9K vs $449K, 10 dic $474,3K vs $488K (±3%). Se muestran como «según DefiLlama».
- El supply circulante de CMC (≈ 453.000M) no coincide con el de la página oficial (399.000M); se usa CMC como en los demás tokens.

### Logo

- Pump.fun no publica un kit de marca. Sus [Trademark Guidelines](https://intercom.help/pumpfun-web/en/articles/11397991-trademark-guidelines) piden permiso explícito para usar sus marcas. Por eso PUMP no usa logo: el distintivo muestra las letras del ticker.

## ETH (Ethereum) — Alchemy (ejecución + Beacon) + DefiLlama + CoinMarketCap

Verificado el 2026-12-11 llamando a cada API. Scripts: `scripts/fetch-market.ts` (`npm run fetch:market -- eth`) y `scripts/fetch-eth.ts` (`npm run fetch:eth -- eth`, después del de mercado).

### Quema por bloque (exacta) — Alchemy `eth-mainnet`

| Dato | Método (CU) | Campos |
|---|---|---|
| Tarifa base y de blobs de 1.024 bloques | `eth_feeHistory` (10) | `baseFeePerGas`, `gasUsedRatio`, `baseFeePerBlobGas`, `blobGasUsedRatio`, `oldestBlock` |
| Límite de gas, gas usado, gas de blobs y hora de un bloque | `eth_getBlockByNumber` sin transacciones (20) | `gasLimit`, `gasUsed`, `blobGasUsed`, `baseFeePerGas`, `timestamp` |
| Propina sugerida (termómetro) | `eth_maxPriorityFeePerGas` (10) | resultado en wei |

- Quema de un bloque = `baseFeePerGas × gasUsed + baseFeePerBlobGas × blobGasUsed` (EIP-1559 y EIP-4844).
- `gasUsed = gasUsedRatio × gasLimit` es exacto cuando el producto da entero con el límite de los bloques de las puntas del tramo; los bloques donde no da entero (≈15%: los validadores votan límites distintos) se leen uno por uno. Lo mismo con los blobs: el máximo por bloque se toma de bloques reales con blobs (21 blobs × 131.072 desde BPO2).
- Control: el 10 dic 2026 dio **41,9373 ETH** con este método y exactamente lo mismo leyendo los 7.180 bloques uno por uno.
- Costo: ≈ 21.000 CU por día (≈ 0,65M CU por mes). Medir exacto desde el Merge costaría ≈ 25M CU, por eso la medición exacta empieza el **2026-12-01**.
- Costos de CU: [tabla de Alchemy](https://www.alchemy.com/docs/reference/compute-unit-costs).

### Quema antes de la medición (estimada) — DefiLlama

- `https://api.llama.fi/summary/fees/ethereum?dataType=dailyRevenue`: según su metodología, «Amount of ETH burned — base fees plus blob fees», en USD por día desde 2021.
- ETH estimado de un día = USD quemado ÷ precio de cierre de ese día (`coins.llama.fi`, `coingecko:ethereum`). Se suma desde London (2021-08-05) hasta el día anterior a la medición exacta y se muestra como «2021–2026 (estimado)».

### Emisión (estimada) — Alchemy `eth-mainnetbeacon` (Beacon API)

| Dato | Endpoint | Campos |
|---|---|---|
| Recompensa de cada miembro del comité de sincronización en un slot | `POST /eth/v1/beacon/rewards/sync_committee/{slot}` con `[]` | `reward` por validador (512) |
| Recompensas ideales de atestaciones de un epoch | `POST /eth/v1/beacon/rewards/attestations/{epoch}` con `["0"]` | `ideal_rewards[].{effective_balance, source, target, head}` |

- Con la fórmula del protocolo: recompensa del participante = recompensas base totales × 2/64 ÷ 32 ÷ 512, así que la emisión por epoch con participación completa es B = recompensa × 524.288 gwei. Las recompensas ideales dan la participación de cada tarea (pesos 14/26/14 de 64). Emisión/epoch ≈ B × (14·ps + 26·pt + 14·ph + 2·psync) / 56; por día × 225 epochs. Un epoch por día (al mediodía UTC), desde el Merge (2022-09-16).
- No descuenta penalizaciones ni propuestas perdidas: es una cota superior con un error de ~1%. Control: ≈ 1.660 ETH/día en sep 2022 y ≈ 3.000 ETH/día en dic 2026.

### Mercado (DefiLlama, cadena)

| Dato | Endpoint |
|---|---|
| Comisiones de red y quema en USD | `summary/fees/ethereum?dataType=dailyFees` / `dailyRevenue` |
| Volumen DEX de Ethereum | `https://api.llama.fi/overview/dexs/ethereum?excludeTotalDataChartBreakdown=true` (`summary/dexs/ethereum` da 400) |
| TVL de Ethereum | `https://api.llama.fi/v2/historicalChainTvl/Ethereum` (`protocol/ethereum` no tiene TVL) |
| Capitalización y supply | CMC id 1027 «Ethereum» (`v1/cryptocurrency/map?symbol=ETH`) |

### Descartados

- **Etherscan** (`stats/ethsupply2` tiene `BurntFees`): según sus [términos](https://etherscan.io/apiterms), los planes Free/Lite/Standard son solo para uso personal o de investigación.
- **Blockscout**: no publica el total quemado ni la emisión (su `ethsupply` no coincide con el supply real).

### Logo

- `https://ethereum.org/images/assets/svgs/eth-diamond-purple.svg` de [ethereum.org/assets](https://ethereum.org/en/assets/), sin alterar, sobre un círculo claro. Los [términos de ethereum.org](https://ethereum.org/en/terms-of-use/) licencian su material bajo CC BY 4.0 salvo indicación contraria; se acredita en el pie.

## BNB — Alchemy (BNB Smart Chain) + CoinMarketCap + DefiLlama

Verificado el 2026-12-11 llamando a cada API. Scripts: `npm run fetch:market -- bnb` y después `npm run fetch:bnb -- bnb`.

### Quema diaria y Auto-Burns — Alchemy `bnb-mainnet`

- Red «BNB Smart Chain Mainnet» activada en la app de Alchemy (misma clave). Los nodos públicos (`bsc-dataseed.bnbchain.org`) no guardan saldos pasados («missing trie node»); Alchemy sí.
- Dirección de quema: `0x000000000000000000000000000000000000dEaD`. Métodos: `eth_getBlockByNumber` (hora de bloque, para el primer bloque de cada día UTC) y `eth_getBalance` en ese bloque − 1.
- Quema del día = saldo al inicio del día siguiente − saldo al inicio del día. Control: 7–11 dic 2026 entre 55 y 76 BNB por día; DefiLlama `summary/fees/bsc?dataType=dailyRevenue` («Amount of 10% BNB transaction fees that were burned») da ≈ 25.400 US$ ÷ 444 US$ ≈ 57 BNB el 10 dic.
- Los Auto-Burn trimestrales llegan a la misma dirección: saltos de 1,44M (oct 2025), 1,37M (ene 2026), 1,57M (abr), 1,62M (jul) y 1,65M (oct). Un día que crece ≥ 100.000 BNB se divide por bisección hasta el bloque del salto; lo que entra en ese bloque es el Auto-Burn.
- Costo: ≈ 30 llamadas por día nuevo (≈ 600 CU), unos 20.000 CU por mes.

### Total quemado — CoinMarketCap

- `v3/cryptocurrency/quotes/latest?id=1839` («BNB», confirmado con `v1/cryptocurrency/map?symbol=BNB`), campo `total_supply` (131.508.718 el 2026-12-11).
- Total quemado = 200.000.000 (supply inicial) − `total_supply`. Lo que no se midió día por día (Auto-Burns anteriores, quemas en la Beacon Chain) es una fila «anterior», así el total es exacto.
- Meta del Auto-Burn: 100.000.000 BNB.

### Mercado (DefiLlama, cadena BSC)

| Dato | Endpoint |
|---|---|
| Comisiones de red y quema en USD | `summary/fees/bsc?dataType=dailyFees` / `dailyRevenue` |
| Volumen DEX | `overview/dexs/bsc?excludeTotalDataChartBreakdown=true` |
| TVL | `v2/historicalChainTvl/BSC` |
| Precio | `coins.llama.fi`, `coingecko:binancecoin` |

### Logo

- Las [guías de marca de BNB Chain](https://www.bnbchain.org/en/brand-guidelines) piden aprobación antes de usar el logo y los [términos](https://www.bnbchain.org/en/terms) reservan las marcas a BNB Foundation. Se usa igual por decisión del usuario (2026-12-11): `BNB Chain_Symbol_Yellow.svg` sin alterar, sobre un círculo oscuro, con la nota de marca en el pie.

## CAKE — Alchemy (BNB Smart Chain) + DefiLlama + CoinMarketCap

Verificado el 2026-12-11 llamando a cada API. Scripts: `npm run fetch:market -- cake` y `npm run fetch:cake -- cake` (después de BNB, para reusar sus bloques de inicio de día).

### Emisión y quema — contrato de CAKE

- Contrato `0x0E09FaBB73Bd3Ade0a17ECC321fD13a19e81cE82`: `name()` = «PancakeSwap Token», `symbol()` = «Cake», `decimals()` = 18 (llamadas `eth_call` reales).
- Al inicio de cada día UTC (estado al final del bloque anterior al primero del día), con `eth_call` de archivo en Alchemy:
  - `totalSupply()` (`0x18160ddd`): el contrato no destruye CAKE (el saldo de `0x0` es 0 y lo quemado queda en `0x…dEaD`), así que lo que crece en un día es lo emitido.
  - `balanceOf(0x…dEaD)` (`0x70a08231`): lo que crece en un día es lo quemado, y el saldo es el total quemado.
- Control (quincenas de dic 2025 a dic 2026): se emiten y se queman ≈ 120M CAKE cada 15 días. El supply en circulación (total − quemado) pasó de 357,4M (1 dic 2025) a 334,3M (1 dic 2026). Varía unos ±30M según si la emisión de la semana ya se quemó.
- Cómo es el ciclo (bloques revisados el 2026-12-11): una vez por semana una transacción emite ≈ 32–39M CAKE; el 10% va a `0xceba60280fb0ecd9a5a26a1552b90944770a4a0e` y el 90% a `0x009cf7bc…` (que lo pasa a `0xa5f8c5db…`). Días después, `0xceba6028…` envía ≈ 58–60M CAKE a `0x…dEaD` (quema semanal; ej. tx `0x2c86bb5c…` del 7 dic 2026, 57.675.051 CAKE).
- Por eso los períodos se miden entre dos estados justo después de una quema semanal (`buildSupplyBalance` con `batchBurns`). Supply en circulación tras cada quema: 356,8M (2 dic 2025) → 334,1M (8 dic 2026), ≈ −6,7% en el año; ≈ −4% anual en los últimos 30 y 90 días.
- Fuente oficial: [docs de PancakeSwap, CAKE Tokenomics](https://docs.pancake.xyz/protocol/cake-tokenomics): meta de deflación de al menos ~4% por año, tope de 400M, y remite al saldo de la dirección de quema en BscScan y a un tablero de Dune para verificar. Coincide con lo medido.
- `eth_getLogs` no sirve en el plan gratis de Alchemy para BNB (máximo 10 bloques por consulta). Por eso se usan saldos y no eventos.
- Costo: 2 `eth_call` por día.

### Mercado (DefiLlama protocolo «pancakeswap» + CMC 7186)

- Mismos endpoints de protocolo que UNI (`summary/fees/pancakeswap`, `summary/dexs/pancakeswap`, `protocol/pancakeswap`). Precio: `coingecko:pancakeswap-token`.
- CMC id 7186 «Pancake» (`v1/cryptocurrency/map?symbol=CAKE`, rango 75).

### Logo

- `https://tokens.pancakeswap.finance/images/0x0E09FaBB73Bd3Ade0a17ECC321fD13a19e81cE82.png` (la imagen que PancakeSwap sirve para su propia lista de tokens), sin alterar. No se encontraron condiciones de marca publicadas (las páginas de marca de sus docs dan 404); nota de marca en el pie.

## Validación contra DefiBurn (spec §2)

Referencia de la spec: DefiBurn al 2026-12-10. Nuestros datos al 2026-12-11 04:19 UTC (último bloque finalizado 26,604,532).

| Métrica | DefiBurn | DefiBlaze | Diferencia | Comentario |
|---|---|---|---|---|
| Tarifas de protocolo 24h | ≈ $218K | $218,406 (día 2026-12-09) | 0% | Mismo dato de DefiLlama. El día cerrado 2026-12-10 da $154,310. |
| Total quemado | ≈ 115.63M | 115.47M al cierre del 12-09 · 115.58M al cierre del 12-10 | −0.1% / −0.04% | Programática 15.58M + única 100M. |
| YTD 2026 | ≈ 15.77M | 15.44M al cierre del 12-09 · 15.55M al cierre del 12-10 | −2.1% / −1.4% | El YTD de DefiBurn es mayor que su propia quema programática total (115.63M − 100M = 15.63M), así que su cifra no es consistente. La nuestra excluye las quemas del 27 al 31 dic 2025 (28,000 UNI). |
| Último día | ≈ 40K | 110,000 (12-10) · 92,000 (12-09) | **> 5%** | Las quemas que llegan por puente se ejecutan en un lote diario entre las 08:00 y las 08:25 UTC. El 12-10 el acumulado pasó 40K hacia las 08:11 UTC: lo más probable es que DefiBurn mostrara el **día en curso** al momento de la captura. Nosotros mostramos el último día UTC **cerrado**, como define la spec §4. |

## Condiciones de uso comercial (revisado 2026-12-11)

| Servicio | Estado | Detalle |
|---|---|---|
| DefiLlama (API gratuita) | **Dudoso** | Los [Términos](https://defillama.com/terms) (vigentes desde 24 jun 2025) otorgan licencia "for personal, non-commercial purposes" y prohíben explotar el contenido y los datos con fines comerciales sin consentimiento escrito previo. La documentación de la API dice que es "free, open-source" pero no menciona uso comercial. |
| CoinMarketCap Basic | Permitido, con atribución | La [página de precios](https://coinmarketcap.com/api/pricing/) marca "Commercial use" en el plan Basic gratuito (15.000 créditos/mes). Los [términos comerciales](https://coinmarketcap.com/legal/pro-api-terms-commercial/) exigen mostrar "Data provided by CoinMarketCap.com" con link. |
| Alchemy (Free) | Permitido para uso propio | Los [Términos](https://www.alchemy.com/policies/terms) dan derecho a usar los servicios "solely for your internal business purposes", también en el plan Free. No se puede revender el acceso. Free: 30M CU/mes. |
| Blockscout | **Sin confirmar** | No se encontraron términos de la API. Plan Free: 100.000 créditos/día, requiere clave. Es solo respaldo. |
| Logo de HYPE (Hyper Foundation) | Permitido, con condiciones | Archivo `Hyperliquid_Blob_Green.svg` del [Brand kit oficial](https://hyperliquid.gitbook.io/hyperliquid-docs/brand-kit), sin modificar, sobre un círculo del color oscuro oficial (#011916): `public/tokens/hype.svg`. Las [Trademark Guidelines](https://hyperliquid.gitbook.io/hyperliquid-docs/brand-kit/foundation-trademark-guidelines) (14 nov 2026) permiten usar las marcas para referirse al ecosistema y en sitios informativos sobre Hyperliquid. Prohíben alterar, recolorear o deformar el logo, combinarlo con otras marcas, sugerir afiliación o respaldo y la explotación comercial que sugiera una conexión. Piden atribución: el pie de la página de HYPE dice que son marcas de Hyper Foundation y que DefiBlaze es independiente. La licencia es revocable: si Hyper Foundation lo pide, se vuelve a las letras. |
| Solana RPC público (api.mainnet-beta.solana.com) | **Sin confirmar** | Gratis y sin clave, con límite de frecuencia. La documentación de Solana lo recomienda para pruebas, no para producción. Se usa solo mientras Solana no esté activado en la app de Alchemy (mismos términos que en Ethereum). |
| Alchemy Beacon API (`eth-mainnetbeacon`, misma clave) | Mismos términos que Alchemy | Endpoints de recompensas de la Beacon chain, ≈ 2–3 llamadas por día. |
| Cloudflare Pages (Free) | Permitido | El [Self-Serve Subscription Agreement](https://www.cloudflare.com/terms/) no prohíbe el uso comercial. Free: 500 builds/mes. |

## Pendiente

- **DefiLlama: uso comercial.** Decisión del dueño (2026-12-11): se sigue usando la API gratis. Si DefiLlama reclama o pide que se deje de usar, se pasa a su plan pago (requiere cambiar el endpoint y agregar una clave en los Secrets). Precio y condiciones del plan pago: sin verificar.
- **X Layer:** tiene TokenJar y Releaser, pero no se encontró su puente L1 en documentación oficial. Hasta hoy no apareció ninguna quema sin atribuir que pueda venir de ahí (las 25 sin atribuir suman ≈ 5 UNI, de billeteras sueltas).
- **Blockscout:** no se encontraron sus términos de uso de la API. Es solo respaldo.

- **Logo PUMP (actualizado 2026-12-11):** el dueño del sitio decidió usarlo igual. Se usa el logomark oficial en vector tal como lo sirve pump.fun (`svg[aria-label="pump.fun logomark"]` en https://pump.fun/pump-token), sin alterar, sobre un círculo oscuro, solo para identificar el token, con aviso de marca y de no afiliación en el pie.

## LINK (Chainlink)

- Token: contrato `0x514910771AF9Ca656af840dff83E8264EcF986CA` en Ethereum; `name()` = "ChainLink Token", `symbol()` = "LINK", `totalSupply()` = 1.000.000.000 (fijo). Verificado con `eth_call` el 2026-12-11. LINK no se quema por protocolo (la dirección 0x…dEaD tiene apenas ~110 LINK enviados por particulares).
- Chainlink Reserve: `0x9A709B7B69EA42D5eeb1ceBC48674C69E1569eC6` (Ethereum), tomada del enlace a Etherscan de la página oficial [metrics.chain.link/reserve](https://metrics.chain.link/reserve). Esa página informó 7,21M LINK el 2026-12-11 y el saldo leído en la cadena dio 7.214.030 LINK. Las entradas llegan una vez por semana.
- Lectura: `balanceOf(reserve)` al inicio de cada día UTC (estado al final del bloque anterior al primer bloque del día), con Alchemy (archivo) en Ethereum. `scripts/fetch-reserve.ts`. El crecimiento diario es lo acumulado ese día. No se presenta como quema: ese LINK puede volver a usarse.
- Liberado a circulación: `circulating_supply` de CoinMarketCap (id 1975, verificado en `/v1/cryptocurrency/map`), guardado una vez por día en `reserve_state.json` desde la primera corrida. El historial de CoinMarketCap es pago, así que este dato empieza el 2026-12-11.
- Volumen 24h: DefiLlama no tiene volumen para Chainlink (no es un DEX; `summary/dexs/chainlink` da HTTP 400). Se usa `volume_24h` de CoinMarketCap (volumen de trading del token) y `volume_change_24h` para el día anterior.
- Tarifas e ingresos: DefiLlama `summary/fees/chainlink` (`dailyFees`, `dailyRevenue`). La metodología de DefiLlama cuenta como ingresos el LINK que pasa a la Reserve.

## Ingresos (todas las monedas)

- Sección «Ingresos»: `dailyFees` (tarifas que pagan los usuarios) y `dailyRevenue` (lo que se queda el protocolo) de DefiLlama `https://api.llama.fi/summary/fees/<slug>`, ya guardados en `protocol_daily.json` (`swapFees`, `protocolFees`). Se muestran por mes y en totales de 30 días, último año y desde el primer dato.
- Para Ethereum y BNB Chain, DefiLlama publica su metodología: tarifas = gas/comisiones pagadas; ingresos = la parte quemada. Para Uniswap, Hyperliquid, Pump.fun, PancakeSwap y Chainlink la API devuelve `methodology: null`; se usan las definiciones generales de DefiLlama.

## Google AdSense (verificación)

- Publisher ID `ca-pub-4987826795827250` y la línea de `public/ads.txt` (`google.com, pub-4987826795827250, DIRECT, f08c47fec0942fa0`), copiadas de la pantalla «Verifica la propiedad del sitio» de AdSense el 2026-12-11. Además, la metaetiqueta `google-adsense-account` en todas las páginas. No carga anuncios ni cookies: los anuncios siguen apagados (`NEXT_PUBLIC_ADS_ENABLED=false`) hasta que AdSense apruebe el sitio.

### CAKE: de dónde sale lo quemado (revisado el 2026-12-13)

- Casi todo lo que llega a `0x…dEaD` sale de la billetera `0xceba60280fb0ecd9a5a26a1552b90944770a4a0e`, que quema una vez por semana (desde dic 2025, 3.042M CAKE enviados ≈ todo el crecimiento del saldo de quema).
- Esa billetera recibe CAKE de: `0xa5f8c5dbd5f286960b9d90548680ae5ebff07652` (recibe el ~90% de cada emisión semanal; lo que devuelve es emisión no repartida), de `0x0` (el ~10% de cada emisión se emite directo a ella) y de otras direcciones (recompras y productos). Direcciones observadas en la cadena con `alchemy_getAssetTransfers` (Alchemy, BNB), no publicadas en la documentación.
- `scripts/fetch-cake.ts` guarda cada quema en `burn_sources.json`, repartida en proporción a lo recibido desde la quema anterior.
- Resultado desde dic 2025: 2.738M emisión no repartida, 274M emitido para quemar, 29,4M recompras y otros (~2,4M por mes). Es del mismo orden que los ingresos para holders de PancakeSwap en DefiLlama (dailyHoldersRevenue ≈ US$2,0M en 30 días ≈ 1,4M CAKE).
- El tablero oficial de PancakeSwap en Dune (dune.com/pancakeswap/PancakeSwap-CAKE-Tokenomics) muestra la misma escala bruta: ~57,47M emitidos y ~57,68M quemados por semana (semana del 7 dic 2026: la quema de 57.675.051 CAKE es exactamente la transferencia de `0xceba…` a `0x…dEaD` de ese día que lee nuestro script).
- La documentación cuenta además como quemado el CAKE bloqueado en el antiguo CAKE Pool, sin publicar dirección ni monto; no se incluye. Tope de supply: 400M (docs, propuesta aprobada en ene 2026).
- El volumen 24h de CAKE es el de los intercambios de PancakeSwap (DefiLlama), no el volumen de trading del token.

## SOL (Solana) — agregado el 2026-12-13

- **CoinMarketCap id 5426** (endpoint `/v1/cryptocurrency/map?symbol=SOL`, "Solana", rank 7). Precio DefiLlama `coingecko:solana`.
- **Emisión** (Solana JSON-RPC vía Alchemy, `scripts/fetch-sol.ts`):
  - `getInflationGovernor` → `initial` 0.08, `taper` 0.15, `terminal` 0.015, `foundation` 0 (leído el 2026-12-13).
  - `getInflationRate` → `total` 0.035146 en el epoch 1113.
  - `getSupply` → `total` 639.194.536 SOL y `circulating` 594.326.828 SOL (lamports ÷ 1e9).
  - Emisión del día = `rate.total` × `supply.total` ÷ 365,242199 (≈ 61.500 SOL/día). Se guarda una lectura por día en `sol_state.json`; los días anteriores a la primera lectura se reconstruyen con el calendario del governor (la tasa ÷ 0,85 por año hacia atrás, con piso `terminal`) y el supply hacia atrás (supply − emisión + quema).
  - SIMD-0228 (emisión según el mercado): el PR #228 del repo solana-foundation/solana-improvement-documents figura cerrado y no hay archivo 0228 en `proposals/`. No se encontró otro cambio de emisión activado.
- **Quema**:
  - Comprobado en la cadena el 2026-12-13 con `getBlock` en los slots 481148035, 481148042 y 481148066 (`transactionDetails: full`, `rewards: true`): Σ `meta.fee` − recompensa `Fee` del líder = 1.252.500 / 1.190.000 / 1.102.500 lamports, ≈ la mitad de 5.000 lamports × firmas (1.250.000 / 1.175.000 / 1.100.000; la diferencia son firmas de precompilados). La comisión mínima por firma es 5.000 lamports. La comisión de prioridad va entera al líder.
  - SIMD-0096 (prioridad 100% al validador): "Activated" en el repo de SIMDs. DefiLlama da la activación en el slot 320.112.000 (2025-02-12).
  - SOL quemado por día = `dailyRevenue` de `https://api.llama.fi/summary/fees/solana` (USD; según la metodología de DefiLlama, lo quemado: 50% de la comisión base, y 50% de la de prioridad antes de la SIMD-0096) ÷ el precio del día. Es una estimación; la serie empieza el 2021-01-17.
- **Comparativa SOL / ETH / CAKE** (`src/lib/supply-compare.ts`): ventana de 30 días de cada una (CAKE: entre quemas semanales). El % anual es sobre el supply total para SOL y sobre el circulante para ETH y CAKE.
- **CAKE: punto de cierre de las ventanas** (2026-12-15). La emisión de CAKE no cae siempre el mismo día, así que a veces una semana cierra con CAKE recién emitido sin quemar (ej. 14 dic 2026: el supply después de la quema quedó 5,45M más alto que la semana anterior). Las ventanas de 30 días, 90 días y 1 año ahora van de quema a quema, eligiendo entre las quemas de cada tramo de 14 días la que dejó el supply más bajo (mismo criterio que la base de supply del Radar). Resultado al 15 dic 2026: −2,7%/año (30 días), −4,0% (90 días) y −6,9% (1 año), contra +17,1% a 30 días con el criterio anterior. Coincide con la meta oficial de al menos −4% por año.
- **Portada: tarjeta de CAKE** (2026-12-15). Muestra el neto semanal: (quema − emisión) por día del último año × 7, al precio actual (≈ 429K CAKE por semana). La quema bruta de la última tanda (ej. 60,23M CAKE el 14 dic 2026, tx `0x95dd0fae…`, verificada en la red: transferencia de `0xceba…` a `0x…dEaD`) queda como dato chico «Bruto». CAKE no entra en el podio ni en «Más quemó hoy».
- **Comparativa con todas las monedas** (2026-12-15). Además de ETH, SOL y CAKE, el cuadro «Cambio del supply por año» y las tarjetas suman BNB, HYPE, PUMP, ASTER, JUP, UNI y SKY desde 30 días: lo que sale (quemas regulares; recompras guardadas en JUP; antes de la lectura en la red, PUMP con recompras y HYPE con ingresos de DefiLlama ÷ precio) contra lo que entra (HYPE: desbloqueos de su billetera; el resto: crecimiento del circulante de CoinMarketCap, guardado desde el 13 dic 2026; si no cubre el período se marca «sin medir» y el % cuenta solo lo que sale). Las quemas extraordinarias únicas no cuentan como ritmo, salvo las Auto-Burn trimestrales de BNB. En 7 días solo ETH y SOL. LINK no entra: acumula una reserva.
- **LINK: sin cuadro «Liberado vs acumulado»** (2026-12-15). Se sacó porque los snapshots diarios de CoinMarketCap todavía no alcanzan para mostrar datos.

## JUP (Jupiter) — agregado el 2026-12-13

- **CoinMarketCap id 29210** ("Jupiter", `jupiter-ag`, `platform.token_address` = el mint de abajo). Precio DefiLlama `coingecko:jupiter-exchange-solana`.
- **Mint** `JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN` (docs.jup.ag/user-docs/more/jup-token, "Contract address"). En la cadena (`getAccountInfo`, jsonParsed): `mintAuthority: null`, 6 decimales. Por eso el supply no puede crecer.
- **Supply inicial 10.000M**: la propuesta de reducción de supply (discuss.jup.ag/t/…/20919, 1 ago 2024) propone pasar "from 10B to 7B". La documentación la describe como "community-approved". `getTokenSupply` el 2026-12-13: 6.861.485.326 JUP, así que lo quemado es 3.138.514.674.
- **Litterbox Trust**: billetera `6tZT9AUcQn4iHMH79YZEXSy55kDLQ4VbA3PMtfLVNsFX`, publicada en docs.jup.ag/user-docs/more/jup-token/transparency ("50% of onchain revenue is sent to the Litterbox Trust"; "has burned approximately 134 million JUP"). Su cuenta de token `DpVH8xQZ4aapxwZ6KW9nuEUs9zEePa8HQvXny9Ajj93T` (`getTokenAccountsByOwner`) tenía 202.167.494 JUP el 2026-12-13. Recibe compras chicas todo el día: 111.493 firmas desde el 2025-02-17, unas 150–250 por día.
- **Lectura diaria** (`scripts/fetch-jup.ts`, `jup_state.json`): supply, saldo del Litterbox y supply circulante de CMC. Entre dos días: quemado = baja del supply; recomprado = suba del Litterbox + quemado; desbloqueado = suba del circulante (mínimo 0).
  - El circulante de CMC (3.319.369.204) coincide con `circSupply` de la API de tokens de Jupiter (lite-api.jup.ag/tokens/v2/search).
  - No hay historia gratis de desbloqueos: `api.llama.fi/emission/jupiter` responde HTTP 402 (pago). El cuadro arranca el 2026-12-13.
- **DefiLlama**:
  - Protocolo padre `jupiter`: TVL, tarifas e ingresos, y `dailyHoldersRevenue` = "JUP bought back into the Jupiter Litterbox wallet since 2025-02-17" (USD).
  - Volumen: `summary/aggregators/jupiter-aggregator` (volumen enrutado).
  - La serie de recompras tenía días en 0 después del 2026-12-08 (atraso de DefiLlama). En la cadena el Litterbox siguió recibiendo compras.
- **Gobernanza 2026** (sin resultado oficial encontrado): votación "Net-Zero Emissions" (17–21 feb 2026, discuss.jup.ag/t/…/39948) para postergar Jupuary y pausar emisiones del equipo. Un posteo posterior ("Following the latest vote we have postponed this", 16 may 2026) sugiere que ganó; no se usa como dato.
- **Logo**: ícono que sirve la API de tokens de Jupiter (`icon` en lite-api.jup.ag/tokens/v2), convertido a PNG sin cambios.

## ASTER (Aster) — agregado el 2026-12-13

- Los documentos oficiales (docs.asterdex.com, asterdex.com y su blog de Medium) responden HTTP 403 a la lectura automática. Todo lo de abajo se verificó en la cadena, en CoinMarketCap o en DefiLlama.
- **Contrato** `0x000Ae314E2A2172a039B26378814C252734f556A` (BNB Chain).
  - En la cadena (`eth_call`): name "Aster", symbol "ASTER", 18 decimales, `totalSupply` 8.000.000.000.
  - CoinMarketCap id 36341 ("Aster", `aster`) tiene el mismo `platform.token_address`, max_supply 8.000M y total_supply 7.735.001.908.
  - Precio DefiLlama: `coingecko:aster-2`.
- **Quemas**: envíos del token a `0x000000000000000000000000000000000000dEaD`, leídos con `alchemy_getAssetTransfers` (`scripts/fetch-aster.ts`).
  - Al 2026-12-13 eran 165 envíos (el primero el 2025-09-24), en total 264.998.092 ASTER. 8.000M − 265,0M = 7.735M, el supply total de CMC.
  - Quemas grandes: 77,9M el 2025-12-05 (tx `0xfda509f35c…`), 98,4M el 2026-02-05 (tres tx) y 43,9M el 2026-12-08.
  - Cada dos semanas desde el 2026-06-29, la billetera `0x59d851621827dc1dd9e74d13b36d6de1abc03b19` envía de 2M a 5M. Coincide con la metodología de DefiLlama: "an equal amount which is burned from reserve".
  - A `0x0000…0000` no se envió nada.
- **DefiLlama**:
  - Protocolo padre `aster` (`parent#astherus`; hijos Aster Perps y Aster Spot): tarifas (`dailyFees`) y recompras (`dailyHoldersRevenue`).
  - Metodología: "from Jun 17th 2026, 99% of daily platform fees buy back ASTER via TWAP on Aster Spot (wallet 0xa0edBaBcb48034e368de286b49F9603C7AfA1b60) and are distributed to veASTER stakers".
  - Esa billetera está en la cadena propia de Aster: en BNB Chain tiene unos 30 ASTER, así que las recompras no se leen en la cadena.
  - `dailyRevenue` de `aster` responde "not found", por eso la tarjeta de ingresos usa las recompras (`sources.revenueSeries`).
  - `summary/derivatives/aster` responde HTTP 402 (pago): el volumen es el del token según CMC.
- **Desbloqueos**: no hay calendario gratis (DefiLlama emissions es pago). Se guarda una lectura diaria del supply circulante de CMC (`aster_state.json`) desde el 2026-12-13.
- **Logo**: `blockchains/smartchain/assets/0x000Ae314…556A/logo.png` del repositorio público trustwallet/assets, sin cambios.

## SKY (Sky, ex MakerDAO) — agregado el 2026-12-13

- **Contrato** `0x56072C95FAA701256059aa122697B133aDEd9279` (Ethereum), 18 decimales. Fuentes: developers.skyeco.com (guides/sky/token-governance-upgrade/key-info) y `Sky.sol` en github.com/sky-ecosystem/sky.
  - `totalSupply` en la cadena el 2026-12-13: 23.444.661.705.
  - CoinMarketCap id 33038 (mismo `token_address`): circulante 23.246.518.039.
  - Precio DefiLlama: `coingecko:sky`.
- **Emisión**: SKY acuñado (transferencias desde 0x0) por mes, leído con `alchemy_getAssetTransfers`. Hay acuñaciones hasta 2025-06 y ninguna después. El convertidor MKR→SKY (`0xA1Ea1bA1…3f9a`, chainlog `MKR_SKY`) ya tenía su SKY acuñado: según el repositorio, "burns it and sends the equivalent amount in Sky from the balance".
- **Recompras (Smart Burn Engine)**: chainlog `0xdA0Ab1e0017DEbCd72Be8599041a2aa3bA7e740F`, `getAddress("MCD_FLAP")` = `0x374d9c3d…7407`.
  - El flapper devuelve `gem()` = SKY, `pair()` = `0x2621cc0b3f3c079c1db0e80794aa24976f0b9e3c` (Uniswap v2 USDS/SKY) y `receiver()` = `0xbe8e3e3618f7474f8cb1d074a26affef007e98fb` = `MCD_PAUSE_PROXY` (tesoro).
  - README de dss-flappers: el flapper "buys gem tokens on Uniswap v2. The acquired tokens are sent to a predefined receiver address".
  - Recomprado = transferencias de SKY del par al tesoro (`scripts/fetch-sky.ts`): unas 21.000, de unos 100.000 SKY cada una, cada ~35 minutos.
  - **Excluida** la tx `0x395e70df…27ef9` (2025-02-24, 990,1M SKY): en la misma tx el par emite el evento `Burn` de Uniswap v2. Fue un retiro de liquidez del protocolo, no una compra.
  - Últimos 30 días al 2026-12-12: 200,1M SKY ≈ US$8,8M. DefiLlama `dailyHoldersRevenue` da US$11,8M, pero suma "SKY token buybacks + staking rewards".
- **Quemas**: transferencias del tesoro a 0x0, 444,3M en total (la última el 2026-11-23). El tesoro tenía 198,1M SKY el 2026-12-13.
- **DefiLlama** `sky` (`parent#maker`): tarifas y `dailyRevenue` ("Fees collected minus savings rate paid to DSR, sUSDS and stUSDS depositors") y TVL. El volumen es el del token según CMC.
- **Desbloqueos**: no hay calendario gratis. Se guarda una lectura diaria del supply circulante de CMC (`sky_state.json`) desde el 2026-12-13.
- **Logo**: `blockchains/ethereum/assets/0x56072C95…9279/logo.png` del repositorio público trustwallet/assets, sin cambios.

## Circulante diario (desbloqueos) — `circulating_daily.json`

- Fuente: `circulating_supply` de CoinMarketCap (`/v2/cryptocurrency/quotes/latest`, el mismo pedido que `market.json`), guardado una vez por día UTC por `scripts/fetch-market.ts` para cada moneda con `cmcId`.
- El historial de CoinMarketCap es pago y el plan gratis (Demo) de CoinGecko no cubre uso comercial (su página de precios pone la licencia comercial en Basic/Analyst y planes pagos), así que la serie empieza el 2026-12-13 (sembrada con el `market.json` de ese día).
- Uso: en la Comparativa, «Entró en circulación» = circulante de hoy − la primera lectura del año, solo para monedas con supply pendiente (total − circulante > 0,05%). HYPE usa en cambio las salidas de su billetera bloqueada (`unlocks.json`).
- JUP: «Salió de circulación» suma las recompras del Litterbox Trust (`protocol_daily.json` → `buybacks`, USD de DefiLlama ÷ precio de cada día). El Litterbox no quemó JUP desde octubre de 2025 (revisadas ~2.100 transacciones de su dueño `6tZT9AUcQn4iHMH79YZEXSy55kDLQ4VbA3PMtfLVNsFX` el 2026-12-13).
- PUMP y HYPE en el ranking anual: los días del año antes de la medición diaria en la red (PUMP 2026-12-02, HYPE 2026-11-29) se estiman con USD de DefiLlama ÷ precio de cada día (`yearBackfill` en la configuración del token).
  - PUMP: `protocol_daily.json` → `buybacks` (`summary/fees/pump?dataType=dailyHoldersRevenue`). Verificado el 2026-12-14: del 2 al 12 dic las recompras ÷ precio coinciden día a día con las quemas leídas en Solana (diferencia ≤ 3%), y lo recomprado desde 2025-07-15 (≈166.000M) es menor que lo quemado en total (183.000M): las recompras se queman.
  - HYPE: `protocol_daily.json` → `protocolFees` (`summary/fees/hyperliquid?dataType=dailyRevenue`, igual a `dailyHoldersRevenue`: US$697,1M en 2026). Del 29 nov al 12 dic da ≈795K HYPE contra 825K medidos en las compras del Assistance Fund (−4%); día a día difiere porque el fondo compra con atraso, por eso es una estimación (≈). Los desbloqueos de HYPE de todo el año salen de `unlocks.json` (exactos).

## Indicador de oportunidades: fase 0 (revisado 2026-12-14)

Fuentes verificadas con llamadas reales para el indicador de cripto y acciones.

### Cripto: todo disponible gratis

| Dato | Fuente | Verificado |
|---|---|---|
| Ingresos (revenue) y lo que va al holder (holders revenue): 24h, 7d, 30d, 30–60d, 1 año | `https://api.llama.fi/overview/fees?dataType=dailyRevenue` y `dataType=dailyHoldersRevenue` (campos `total30d`, `total60dto30d`, `total1y`, `category`, `parentProtocol`) | 3.077 y 1.430 entradas. Sumando cada protocolo hijo en su padre: 553 tokens con ingresos, 114 con más de US$1M/año. |
| Token de cada protocolo (gecko_id, cmcId, símbolo, fecha de alta) | `https://api.llama.fi/protocols` (hijos, campo `listedAt`) y `https://api.llama.fi/lite/protocols2` → `parentProtocols` (padres, campo `cmcId`) | Ej.: `parent#aave` → cmcId 7278, gecko_id `aave`. |
| Hackeos | `https://api.llama.fi/hacks` (`date`, `amount`, `defillamaId`, `returnedFunds`) | 1.406 registros. |
| Precio cada hora de las últimas 24h (gráfico chico) | `https://coins.llama.fi/chart/coingecko:<id>?span=24&period=1h` | Devuelve 24 puntos. |
| Market cap, FDV, supply circulante, total y máximo, volumen 24h | CoinMarketCap `v3/cryptocurrency/quotes/latest?id=a,b,c` (plan Basic, ya en uso) | Varios ids cuestan 1 crédito por llamada. |
| Calendario de desbloqueos | `api.llama.fi/emissions` y `/emission/<id>` | **402: pago.** Se usa como aproximación el % en circulación (circulante ÷ máximo o total) y el ritmo de desbloqueo medido con nuestras fotos diarias. |

### Acciones

- **Fundamentales: SEC EDGAR**, `https://data.sec.gov/api/xbrl/companyfacts/CIK##########.json`. Gratis, sin clave. Pide un User-Agent que identifique al cliente y un máximo de 10 pedidos por segundo ([Developer Resources](https://www.sec.gov/developer)). La reutilización está permitida: "All Government-created content on sec.gov and EDGAR public filing content are free to access and reuse" ([Webmaster FAQ](https://www.sec.gov/about/webmaster-frequently-asked-questions)). Verificado con Apple (CIK 320193): ingresos, ganancia neta, flujo operativo, capex, recompras (`PaymentsForRepurchaseOfCommonStock`), dividendos, deuda, caja, intereses, D&A y acciones en circulación. Cubre solo empresas que presentan ante la SEC (EE.UU.).
- **Precios: sin fuente gratis con uso comercial.** Los planes gratis de Massive (ex Polygon), Finnhub, Alpha Vantage, Tiingo, Twelve Data, EODHD, Marketstack y FMP son de uso personal, o piden un plan pago o un acuerdo de licencia para mostrar los datos en un sitio. Ver [Massive](https://massive.com/stocks) y el resumen de licencias de [moneyflock](https://www.moneyflock.com/contents/articles/free-stock-api-commercial-use-licensing). Las bolsas suman sus propias reglas de redistribución. **Bloqueado por la regla de costo $0: decide el dueño.**

### Implementación (fase 1, cripto)

- Script: `scripts/fetch-opportunities.ts` (`npm run fetch:opportunities`), en cada corrida del robot. Escribe `data/opportunities/crypto.json`, `crypto_history.json` (una fila por día UTC) y `crypto_supply.json` (circulante diario por token, para medir desbloqueos a 30 días).
- Tokens sin `cmcId` en DefiLlama se emparejan con `https://pro-api.coinmarketcap.com/v1/cryptocurrency/map?listing_status=active&limit=5000&sort=cmc_rank` (0 créditos, verificado): por slug igual al id de CoinGecko, o por símbolo único cuando el market cap de CMC coincide ±50% con el de DefiLlama.
- Precio por hora: `https://coins.llama.fi/chart/coingecko:a,coingecko:b?span=24&period=1h` en tandas de 20; si una moneda no existe la tanda da 400 y se reintenta una por una.
- Hackeo: cuenta si perdió al menos US$1M no devuelto (`amount − returnedFunds`) en los últimos 365 días.
- Antigüedad: `listedAt` de DefiLlama; un protocolo sin `listedAt` se tomó antes de que DefiLlama guardara esa fecha y se considera antiguo.
- Las cadenas (ETH, SOL, BNB) no entran: sus ingresos están en DefiLlama como cadena, no como protocolo.
- Logos: solo los de las monedas que ya tienen página en el sitio. Las demás usan letras, para no cargar imágenes de terceros en el navegador del visitante (política de privacidad).
- Logos (2026-12-14, pedido del dueño): campo `logo` de DefiLlama (`https://icons.llamao.fi/icons/protocols/<x>?w=64&h=64`, webp de ~1 KB). Se descargan una vez a `data/opportunities/logos/` y `scripts/copy-opportunity-logos.mjs` los copia a `public/opp-logos/` antes del build: el visitante no carga imágenes de terceros. Son marcas de sus dueños; la página lo aclara. Las monedas con página propia usan el mismo logo que su página.

### Radar cripto: vesting terminado (revisado 2026-12-14)

La base "Supply desbloqueado" pasa también para los tokens de `VESTING_DONE` (`src/lib/opportunities.ts`): ya no les queda ningún tramo de equipo, inversores o tesorería por desbloquear, y lo que no circula está en la tesorería de la DAO, que solo se mueve por votación. Cada token se revisa a mano; no hay fuente gratis que lo informe automáticamente (las APIs de desbloqueos de DefiLlama son pagas).

| Token | Dato | Fuente |
| --- | --- | --- |
| UNI (`uniswap`) | Último desbloqueo el 2024-09-16, 100% desbloqueado; la DAO quemó 100M UNI de la tesorería en dic-2025 | https://tokenomist.ai/uniswap/unlock-events · https://www.fxstreet.com/cryptocurrencies/news/uniswap-token-fully-unlocked-but-only-25-of-the-supply-is-in-circulation-whats-next-for-uni-202409181411 · https://cointelegraph.com/news/uniswap-executes-100m-uni-burn-after-fee-switch-approval |
| LDO (`lido-dao`) | Vesting de equipo, inversores y tesorería terminado; la tesorería no tiene calendario de emisión y se mueve por votos de la DAO | https://thedefiant.io/news/defi/lido-set-to-complete-final-token-unlock · https://blog.lido.fi/introducing-ldo/ |

### Radar cripto: supply neto en baja (revisado 2026-12-14)

La base "Supply desbloqueado" pasa también si el supply en circulación (emitido − quemado) bajó en las últimas 52 semanas, medido en la red por el propio sitio. Hoy solo CAKE tiene esa medición diaria (`data/cake/cake_state.json`: `totalSupply()` del contrato y saldo de `0x…dEaD` al inicio de cada día, ver la sección de CAKE). Como la emisión y la quema son semanales, cada lado toma el valor más bajo de una ventana de 14 días (justo después de una quema). Medido el 2026-12-14: 356,4M CAKE (9 dic 2025) → 334,1M (8 dic 2026), −6,3%. Campo `netSupplyYear` en `crypto.json`.

### Radar: páginas por token y por acción (2026-12-14)

Cada token y cada acción del Radar tiene su página (`/[locale]/radar/token/<slug>` y `/[locale]/radar/stock/<slug>`), generada solo con los archivos de `data/opportunities/` (sin llamadas nuevas a APIs). `crypto_seen.json` y `stocks_seen.json` guardan, para cada activo analizado alguna vez, el último día visto y su fila (sin la línea de 24 h): así la página sigue existiendo, con el aviso "fuera del análisis desde…", si un token o una acción deja de pasar los filtros. El slug es el símbolo en minúsculas; si dos activos comparten símbolo, se usa su id. Los excluidos no tienen página (solo aparecen en el buscador con su motivo).

### Indicador de oportunidades: acciones (fase 2)

El precio de cada acción sale de su versión tokenizada en CoinMarketCap: el plan Basic permite uso comercial, el mismo permiso que ya usamos para cripto. Los números del negocio salen de la SEC. Script: `scripts/fetch-stocks.ts` (`npm run fetch:stocks`), con cada actualización de datos.

| Dato | Fuente | Verificado |
| --- | --- | --- |
| Acciones tokenizadas | CMC `GET /v1/cryptocurrency/map` (0 créditos), filtrado por nombre "tokenized stock" | 2026-12-14: unas 655, de Ondo (~400), xStock (~180), Robinhood (~100), Coinbase, Reality, Backpack y Hyperliquid |
| Precio y variación 24 h | CMC `GET /v3/cryptocurrency/quotes/latest?id=…` (1 crédito cada 100 ids, ~7 por corrida) | NVDAX 125,58, AAPLX 332,13 |
| Logo | CMC `GET /v2/cryptocurrency/info?id=…` campo `logo` (s2.coinmarketcap.com, 64 px PNG). Se descarga una vez a `data/opportunities/logos/stock-<ticker>.png`; preferimos el token de Ondo, que muestra el logo de la empresa | 2026-12-14 |
| Precio por hora 24 h | DefiLlama `coins.llama.fi/chart/<chain>:<address>?span=24&period=1h` con la dirección del token que da CMC (`platform.token_address`) | Ondo en Ethereum: 24 puntos |
| Ticker → empresa | SEC `https://www.sec.gov/files/company_tickers.json` | 10.348 tickers |
| Sector | SEC `https://data.sec.gov/submissions/CIK##########.json` campo `sic` | Apple 3571 |
| Informes | SEC `https://data.sec.gov/api/xbrl/companyfacts/CIK##########.json` (US GAAP, 10-K y 10-Q) | Apple, Microsoft, Coca-Cola, NVIDIA, Alphabet, Pfizer, Walmart |

**Cruce token → empresa.** El ticker se deduce del símbolo según el emisor: AAPLX (xStock), AAPLon (Ondo), AAPLc (Coinbase), rAAPL (Reality), AAPL (Robinhood, Hyperliquid, Backpack). Se acepta si el ticker existe en la SEC y la primera palabra del nombre coincide, o si dos emisores distintos apuntan al mismo ticker. Los tokens "Wrapped" se ignoran.

**Precio.** Los emisores no siempre coinciden. Ondo suma los dividendos al precio, y tras un split algunos tokens no se ajustan (ServiceNow: Ondo $383, Coinbase y Reality $77). Se usa el precio que comparten la mayoría de los tokens (±6% de la mediana), tomado del más operado. Con solo dos tokens que no coinciden, se usa el más operado. Si la cantidad de acciones cambió más de +50% o −35% en un año (split o fusión), hace falta que dos emisores confirmen el precio; si no, la empresa queda afuera como "precio sin confirmar".

**Números (últimos 12 meses).**
- Último año fiscal + año en curso − mismo período del año anterior.
- Ingresos: `Revenues`, `RevenueFromContractWithCustomer…` o `SalesRevenueNet`, la etiqueta con el dato más reciente.
- Ganancia: `NetIncomeLoss`.
- Flujo de caja libre: `NetCashProvidedByUsedInOperatingActivities` − `PaymentsToAcquirePropertyPlantAndEquipment`.
- EBITDA: `OperatingIncomeLoss` (o resultado antes de impuestos + intereses) + amortizaciones.
- Deuda: `LongTermDebt` o `LongTermDebtNoncurrent` + `LongTermDebtCurrent`, más deuda de corto plazo.
- Caja: efectivo + inversiones de corto plazo.
- Dividendos: `PaymentsOfDividends`, dividendos declarados o dividendo por acción × acciones.
- Recompras: `PaymentsForRepurchaseOfCommonStock`.
- Acciones: `dei:EntityCommonStockSharesOutstanding`; si es más viejo, las del balance o el promedio diluido.
- Una etiqueta con datos de más de 13 meses antes del último período se ignora.

**Caché y límites.**
- Los datos de la SEC se guardan en `data/opportunities/stocks_sec.json` y se renuevan cada 7 días, hasta 40 empresas por corrida.
- Se hacen como máximo 8 pedidos por segundo, con User-Agent `DefiBlaze defiblaze.online contacto@defiblaze.online`, según la guía de acceso de la SEC.
- La primera carga se hizo a mano, con unas 390 empresas.

**Quedan afuera.**
- Financieras (SIC 6000–6799).
- Las que no presentan informes en formato de EE.UU., como la mayoría de las extranjeras (20-F con IFRS).
- Informes de más de 200 días.
- Market cap menor a US$2.000M.
- Precio sin confirmar.

**Bases.**
- Rentable: ganancia neta y flujo de caja libre mayores a 0.
- Retorno: (dividendos + recompras) / market cap ≥ 2%, o las acciones bajaron al menos 1% en un año.
- Deuda: deuda neta / EBITDA < 3, o caja neta.
- Barata: promedio de percentiles de P/E, EV/EBITDA y P/FCF en el sector ≤ 35 (un múltiplo negativo cuenta como 100) y P/E ≤ 30. Si el sector tiene menos de 8 empresas, se compara contra todas.

## Seguimiento de ballenas — fase W0 (revisado 2026-12-15)

Objetivo: detectar movimientos grandes en Ethereum, BNB Chain y Solana, su valor en USD, origen y destino, y si van hacia o desde un exchange. Todo con fuentes gratis que permiten uso comercial.

### Fuentes aceptadas

| Fuente | Uso | Verificación |
|---|---|---|
| **Alchemy** (`ALCHEMY_API_KEY`, ya en uso) | Base de las tres cadenas | Probado el 2026-12-15 con llamadas reales (ver abajo). Términos: uso para fines propios, también en el plan Free (ver «Condiciones de uso comercial»). |
| **PublicNode** (sin clave) | Respaldo si Alchemy falla o se queda sin cuota | `ethereum-rpc.publicnode.com` (`eth_blockNumber`), `bsc-rpc.publicnode.com` (`eth_blockNumber`) y `solana-rpc.publicnode.com` (`getSlot`) respondieron 200 el 2026-12-15. Los [Términos](https://www.publicnode.com/terms) permiten el uso automatizado "for development and production purposes" sin autorización previa, y mostrar los datos de la cadena a los usuarios; prohíben revender el acceso o los datos como producto aparte (RPC o API de datos) y saltear los límites rotando IP o claves. No publican límites numéricos (responden 429 al pasarse). No piden atribución. |
| **Listas oficiales de reservas de exchanges** | Saber qué wallet es de qué exchange | Ver «Wallets de exchanges». |

### Alchemy: métodos probados (2026-12-15)

| Método | Cadena | Resultado | Costo ([tabla de CU](https://www.alchemy.com/docs/reference/compute-unit-costs)) |
|---|---|---|---|
| `alchemy_getAssetTransfers` (`category` `external` + `erc20`, `excludeZeroValue`, `withMetadata`) | Ethereum (`eth-mainnet`) | 200. Campos: `blockNum`, `hash`, `from`, `to`, `value` (ya en unidades), `asset`, `category`, `rawContract.address`/`decimal`, `metadata.blockTimestamp` | 120 CU |
| `alchemy_getAssetTransfers` | BNB (`bnb-mainnet`) | 200, mismos campos (también trajo `metadata.blockTimestamp`, aunque la [documentación](https://www.alchemy.com/docs/reference/alchemy-getassettransfers) dice que `withMetadata` es solo de ETH, Base, Polygon, Arbitrum y Optimism: no depender de eso, usar el bloque) | 120 CU |
| `alchemy_getTokenBalances` (`erc20`) | Ethereum y BNB | 200: `address`, `tokenBalances[].contractAddress`, `tokenBalance` (hex) | 20 CU |
| `getTokenLargestAccounts` | Solana (`solana-mainnet`) | 200: las 20 cuentas de token más grandes (`address`, `amount`, `decimals`, `uiAmountString`). Son cuentas de token; el dueño se lee con `getAccountInfo` (`jsonParsed`, `owner`) | 20 CU |

- `alchemy_getAssetTransfers` filtra por `contractAddresses`, `fromAddress` y `toAddress`, pagina de a 1000 (`maxCount` 0x3e8, `pageKey`). **No filtra por valor**: hay que traer todo el rango y quedarse con lo grande.
- Otros costos: `eth_getLogs` 60, `eth_getBlockByNumber` 20, `eth_call` 26, `eth_getBalance` 20; Solana `getSignaturesForAddress` 40, `getTransaction` 40, `getTokenAccountsByOwner` 10, `getBalance` 10.
- Plan Free ([precios](https://www.alchemy.com/pricing)): 30M CU por mes, 300 CU/s (≈15 pedidos por segundo). El sitio ya usa parte de ese cupo: en W1 hay que medir el consumo actual y fijar un tope por corrida.
- Estimación para W1: las transferencias nativas de ETH de 2 horas son del orden de 100 páginas (≈12.000 CU por corrida, ≈4,3M CU por mes con 12 corridas por día). Hay que confirmarlo midiendo. En BNB, recorrer todas las transferencias nativas no entra en el cupo: BNB se mide por tokens elegidos y por las wallets seguidas.

### Fuentes descartadas

| Fuente | Por qué |
|---|---|
| **Etherscan API** | Los [términos](https://etherscan.io/apiterms) (1-oct-2026) dicen que los planes Free, Lite y Standard son "for Personal & Research use only" y que el uso comercial (también con publicidad) requiere el plan Advanced o superior, que es pago. Además exige "Powered by Etherscan.io APIs" y prohíbe archivar o replicar sus datos. BNB Smart Chain ya no está en el plan gratis ([cadenas](https://docs.etherscan.io/supported-chains)). |
| **Whale Alert** | No tiene API gratis ([precios](https://whale-alert.io/pricing.html): desde US$29,95/mes) y sus [términos](https://whale-alert.io/terms-and-conditions.html) dan un derecho "non-exclusive, non-transferable … without the right to grant sublicenses". Solo sirve para que el dueño compare a mano; no se copian sus datos. |
| **RPC público de Solana** (`api.mainnet-beta.solana.com`) | Ya figura como «sin confirmar». No se usa para ballenas: se usa Alchemy y, de respaldo, PublicNode. La página de clusters de Solana devolvió 429 el 2026-12-15 y no se pudo releer. |
| **Dune Spellbook** (etiquetas de exchanges) | Licencia [BSL 1.1](https://github.com/duneanalytics/spellbook/blob/main/LICENSE): prohíbe usarlo en una «Data or Analytics Platform» hasta el 3-mar-2027. |
| **brianleect/etherscan-labels** (MIT) | Son etiquetas copiadas de Etherscan (cuyos términos prohíben replicar sus datos), no tiene Solana y no se actualiza desde 2023. |

### Wallets de exchanges (listas oficiales de Proof of Reserves)

| Exchange | Archivo | Qué trae (contado el 2026-12-15) |
|---|---|---|
| **Binance** | Página [Proof of Reserves](https://www.binance.com/en/proof-of-reserves), botón «Download All Address». El botón pide `/bapi/apex/v1/public/apex/market/por/getDownloadUrl?auditId=<id>` (sin login) y abre `https://public.bnbstatic.com/static/proof-of-reserve/wallet_address_<AAAAMMDD>.zip`. Los cortes disponibles salen de `/bapi/apex/v1/public/apex/market/query/auditProofSnapshotCondition`. Último: 2026-12-01 (`PR01DEC26`), 335 MB. | `PR01DEC26_HotCold.csv` (`coin,network,address,balance,Height,Third party custodian name`): **112** wallets únicas en ETH, **75** en BSC y **32** en SOL. `PR01DEC26_Deposit.csv`: direcciones de depósito de clientes, **9.250.283** en ETH y **259.792** en BSC (ninguna en SOL). |
| **OKX** | [Descargas](https://www.okx.com/proof-of-reserves/download), sin login. Último: `https://static.okx.com/cdn/okx/por/chain/por_csv_2026110100_V1.zip` (1-nov-2026, 22 MB). | CSV `coin,Type,Network,Snapshot Height,address,amount,message` (cada fila firma "I am an OKX address"): **23.944** direcciones únicas en ETH y **16.053** en SOL. **No trae BSC.** |
| Bybit, Bitget, KuCoin, Gate, Crypto.com, MEXC, Coinbase, HTX, Kraken | Sin lista descargable confirmada (Bitget, KuCoin y Gate muestran reservas sin direcciones; Crypto.com remite a un panel de Nansen; MEXC 404; Coinbase 403; HTX no resolvió; Bybit no respondió). Pendiente para W1. |

- Son datos que cada exchange publica de sí mismo para demostrar que esas wallets son suyas. Se guardan con exchange, red, fecha del corte y archivo de origen.
- Las wallets calientes y frías (Binance HotCold y las de OKX) entran enteras al sitio. Las 9,25 millones de direcciones de depósito de Binance en ETH **no entran en el repositorio** (cientos de MB). Opciones para W1: usar solo las de BSC (≈260.000), o detectar los depósitos porque la dirección después reenvía los fondos a una wallet caliente conocida.
- Las listas son mensuales: hay que bajar cada corte nuevo. Una wallet que no figura en ninguna lista se muestra como «wallet sin identificar», nunca con un nombre adivinado.

### Reglas del portal

- Solo se nombra una wallet si su dueño la publicó él mismo (exchange en su Proof of Reserves, fondo o proyecto en su documentación). No se intenta identificar personas.
- «Enviado a un exchange» se muestra como «posible venta» y «retirado de un exchange» como «posible acumulación». No son compras ni ventas confirmadas.
- El valor de una cartera es el de los activos que sigue el sitio, no el total de la wallet.
- Se actualiza con el mismo robot que el resto del sitio (cada 2 horas): no es en tiempo real.

### Fase W1 — Ethereum (2026-12-16)

Scripts: `scripts/fetch-exchange-wallets.ts` (diario a las 00:30 UTC; descarga solo si Binance u OKX publicaron un corte nuevo) y `scripts/fetch-whales-eth.ts` (cada 2 horas). Reglas y formato de los datos: `src/lib/whales.ts`.

| Dato | Fuente | Detalle |
|---|---|---|
| Transferencias de tokens | PublicNode `eth_getLogs` (evento Transfer, `0xddf252ad…`) | Un pedido trae 600 bloques (≈2 h; probado: 42.836 logs de USDT en 1,8 s). Si falla, Alchemy `alchemy_getAssetTransfers` filtrado por contrato. **Alchemy Free limita `eth_getLogs` a 10 bloques por pedido** (error `-32600`, probado el 2026-12-15), por eso no se usa ahí. |
| ETH nativo | Alchemy `alchemy_getAssetTransfers` (`external`) | 49 páginas por 600 bloques = 5.880 CU por corrida. |
| ¿Es contrato? | PublicNode `eth_getCode` | Se descartan las transferencias entre dos contratos (pools, routers, bots) salvo que un lado sea un exchange. |
| Hora del bloque | PublicNode `eth_getBlockByNumber` | Solo para los movimientos guardados. |
| Valor de la wallet | PublicNode `eth_getBalance` + `eth_call` `balanceOf` (`0x70a08231`) de cada token seguido | Se revalúa como mucho cada 6 h. |
| Precios | CoinMarketCap `quotes/latest` con los 7 ids en un pedido (1 crédito) | Ids verificados con una llamada real el 2026-12-15: ETH 1027, USDT 825, USDC 3408, DAI 4943, WBTC 3717, UNI 7083, LINK 1975 (WETH usa el precio de ETH). |

Tokens seguidos (contrato, `symbol()` y `decimals()` leídos de la cadena el 2026-12-15): USDT `0xdac17f958d2ee523a2206206994597c13d831ec7` (6), USDC `0xa0b86991c6218b36c1d19d4a2e9eb0ce3606eb48` (6), DAI `0x6b175474e89094c44da98b954eedeac495271d0f` (18), WETH `0xc02aaa39b223fe8d0a0e5c4f27ead9083c756cc2` (18), WBTC `0x2260fac5e5542a773aa44fbcfedf7c193bc2c599` (8), UNI `0x1f9840a85d5af5bf1d1762f925bdaddc4201f984` (18), LINK `0x514910771af9ca656af840dff83e8264ecf986ca` (18).

- Se guarda todo movimiento de al menos **US$1M** (precio del momento de la corrida), de los últimos 7 días. Las wallets se guardan 30 días desde su último movimiento.
- Categorías por valor en activos seguidos: Large Holder US$100K–1M, Whale US$1M–10M, Mega Whale US$10M–100M, Institutional más de US$100M.
- Primera corrida (2026-12-16, 600 bloques): 170.262 transferencias leídas, 184 movimientos guardados (15 hacia exchanges, 16 desde exchanges, 13 entre exchanges, 7 emisiones y 7 quemas de stablecoins, 126 entre wallets), 61 descartados por ser entre contratos y 113 wallets valuadas. Gasto: **5.880 CU de Alchemy** y 1.246 pedidos a PublicNode en 85 s. Con 13 corridas por día son ≈2,3M CU por mes de los 30M del plan Free.
- Cada corrida anota en `data/whales/eth_state.json` el rango de bloques, lo leído y lo gastado (`alchemyCu`, `publicNodeCalls`). Si falla, no escribe movimientos y la siguiente relee los mismos bloques (como mucho 1.800 por corrida para ponerse al día).

### Fase W2 — BNB Chain (2026-12-16)

Script: `scripts/fetch-whales-bsc.ts`, con el mismo rastreador que Ethereum (`scripts/lib/whales-evm.ts`).

- Un bloque cada ≈0,45 s (medido con 1.000 bloques): 2 horas son ≈16.000 bloques.
- **Tokens por PublicNode** (`bsc-rpc.publicnode.com`, `eth_getLogs`, gratis). Volumen medido en 2 horas: USDT 868.103 transferencias (157 s), WBNB 296.713, USDC 45.655, CAKE 5.527. PublicNode responde "query exceeds max results 20000" cuando el tramo trae demasiados resultados: el tramo se parte en dos. A veces responde "pruned history unavailable" (le tocó un nodo sin ese rango): se reintenta. Sin respaldo de Alchemy para tokens, porque USDT solo serían ≈870 páginas (≈104.000 CU) por corrida; si PublicNode falla, la corrida no guarda nada y la siguiente relee los mismos bloques.
- **BNB nativo apagado**: solo se puede leer con Alchemy `alchemy_getAssetTransfers` (`external`): 10 páginas por 800 bloques, o sea ≈200 páginas (≈24.000 CU) por corrida y ≈9M CU por mes, casi un tercio del plan Free. Se activa con `WHALES_BSC_NATIVE=1`. Los movimientos grandes de BNB igual aparecen como WBNB.
- Tokens seguidos (contrato, `symbol()` y `decimals()` leídos de la cadena el 2026-12-16; todos con 18 decimales): USDT `0x55d398326f99059ff775485246999027b3197955`, USDC `0x8ac76a51cc950d9822d68b83fe1ad97b32cd580d`, FDUSD `0xc5f0f7b66764f6ec8c8dff7ba683102295e16409`, WBNB `0xbb4cdb9cbd36b01bd1cbaebf2de08d9173bc095c`, BTCB `0x7130d2a12b9bcbfae4f2634d864a1ee1ce3ead9c`, ETH `0x2170ed0880ac9a755fd29b2688956bd959f933f8`, CAKE `0x0e09fabb73bd3ade0a17ecc321fd13a19e81ce82` (`symbol()` = "Cake"), ASTER `0x000ae314e2a2172a039b26378814c252734f556a`.
- Ids de CoinMarketCap (llamada real 2026-12-16): BNB 1839 (también para WBNB), USDT 825, USDC 3408, FDUSD 26081, BTCB 4023 ("Bitcoin BEP2"), ETH 1027, CAKE 7186, ASTER 36341.
- **Depósitos de clientes de Binance en BNB Chain**: se sacan de `PR<id>_Deposit.csv` (más de 12 millones de filas, leído en streaming porque no entra en un solo texto). Las 259.792 direcciones de red `BSC` (corte 2026-12-01) van a `.cache/whales/deposits_bsc.txt` (11 MB), que **no está en el repositorio**: el robot lo guarda en la caché de GitHub Actions y lo rehace solo si falta o si Binance publicó un corte nuevo. Las de Ethereum (9,25 millones) no se guardan.
- Primera corrida (2026-12-16, ≈16.000 bloques): 22 movimientos de US$1M o más en 2 horas (12 de depósitos de clientes hacia wallets de Binance, 9 entre wallets, 1 retiro de Binance), 0 CU de Alchemy. La siguiente (677 bloques) leyó 58.746 transferencias con 20 pedidos a PublicNode.

### Fase Bitcoin (2026-12-16)

Script: `scripts/fetch-whales-btc.ts`.

- **Fuente: Alchemy, red Bitcoin Mainnet** (`bitcoin-mainnet.g.alchemy.com`, JSON-RPC estilo Bitcoin Core). Hubo que activar la red en la app de Alchemy (gratis, la activó el dueño desde el panel). Costo según la tabla oficial de compute units (https://www.alchemy.com/docs/reference/compute-unit-costs): `getblock`, `getblockhash` y `getblockcount` 10 CU cada uno. `getblock` con verbosity 3 trae, para cada entrada, la salida que gasta (dirección y monto). Un bloque pesa ≈14 MB.
- Uso medido: 12 bloques (≈2 horas), 61.300 transacciones, 250 CU, 42 s. Por mes ≈90.000 CU.
- **Descartadas**:
  - PublicNode Bitcoin: los bloques detallados piden un token personal ("Verbose requests require a personal token"), que requiere crear una cuenta en Allnodes.
  - mempool.space y Blockstream Esplora: sus términos no dicen si el uso en un sitio con anuncios está permitido (mempool.space ofrece "enterprise sponsorship" para más límite). Sin confirmación, no se usan.
  - Alchemy "Bitcoin UTXO Addon" (saldos por dirección): es pago. Por eso **no se calcula el valor de las wallets de Bitcoin**.
- **Cómo se arma un movimiento**: Bitcoin no tiene un único remitente. Por cada dirección de salida que no es también una entrada de la misma transacción, lo que recibe es un movimiento, desde la dirección de entrada que más puso. El vuelto que vuelve a una dirección de entrada se descarta. El vuelto a una dirección nueva no se distingue de un pago y aparece como "transfer".
- Precio: CoinMarketCap id 1 (BTC, verificado con una llamada real).
- **Wallets de exchanges en Bitcoin** (red `BTC` en las listas): Binance 61 (`_HotCold.csv`, corte 2026-12-01; su lista de depósitos de clientes no trae direcciones de Bitcoin) y OKX 6.724 (corte 2026-11-01).
- Primera corrida (bloques 980344–980355): 157 pagos de US$1M o más. 139 entre wallets, 7 hacia exchanges, 6 desde exchanges y 5 entre exchanges.

### Fase W3 — Solana (2026-12-16)

Script: `scripts/fetch-whales-sol.ts`. Las reglas de cada transacción están en `scripts/lib/whales-sol.ts`.

- **Fuente: Alchemy Solana** (`solana-mainnet.g.alchemy.com`, plan Free). Costos según la tabla oficial de compute units: getSignaturesForAddress 40, getTransaction 40, getMultipleAccounts 20, getTokenLargestAccounts 20, getTokenAccountsByOwner 10 y getBalance 10.
- **Descartadas**:
  - PublicNode Solana: getTokenSupply y las demás consultas indexadas piden token personal ("Indexed requests require a personal token").
  - Leer todos los bloques: son ≈18.000 bloques cada 2 horas, a 40 CU cada uno, o sea ≈720.000 CU por corrida. No entra en el plan Free.
  - `getLargestAccounts` (los mayores tenedores de SOL): Alchemy responde HTTP 503.
- **Wallets vigiladas** (`data/whales/sol_watch.json`, se rehace una vez por día):
  - Las wallets de Solana de Binance y OKX (listas de prueba de reservas) con al menos 1.000 SOL, leído con getMultipleAccounts.
  - Los 20 mayores tenedores de cada token (`getTokenLargestAccounts`), solo si son wallets comunes, cuyo dueño es el System Program `11111111111111111111111111111111`. Los pools y demás cuentas de programas quedan afuera.
  - Primera lista: 94 wallets (Binance 16, OKX 25, USDC 13, USDT 12, JUP 9, PUMP 19).
- **Cada corrida**, por wallet:
  - Busca firmas nuevas desde la última leída.
  - Si hay, lee sus saldos.
  - Si un saldo se movió US$1M o más, o si hubo 3 transacciones nuevas o menos, lee esas transacciones (`jsonParsed`).
  - Los movimientos salen de comparar saldos antes y después dentro de cada transacción: SOL con preBalances/postBalances, tokens con preTokenBalances/postTokenBalances, que traen el dueño. Cada dueño que gana US$1M o más es un receptor, emparejado con el dueño que más perdió.
  - Hay un tope de 300 transacciones por corrida; las wallets que no entran conservan su cursor para la corrida siguiente.
- **Límites**:
  - Solo se ven movimientos donde participa una wallet vigilada.
  - Si una wallet con muchas transacciones recibe y envía lo mismo entre dos corridas, el movimiento puede pasar inadvertido.
  - La primera lectura de cada wallet solo fija el punto de partida.
- **Tokens** (mint verificado con getTokenSupply, todos con 6 decimales): USDC `EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v`, USDT `Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB`, JUP `JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN`, PUMP `pumpCmXqMfrsAkQ5r49WcJnRayYRqmXz6ae8H7H9Dfn`.
- **Ids de CoinMarketCap** (llamada real 2026-12-16): SOL 5426, USDC 3408, USDT 825, JUP 29210, PUMP 36507.
- **Costo medido**: armar la lista más la primera lectura ≈13.600 CU. Una corrida normal ≈7.100 CU (94 firmas más los saldos de las wallets activas). Por mes, ≈3–6M CU.
- **Valor de las wallets**: se publica solo el de los mayores tenedores con actividad en los últimos 30 días. Las wallets de exchanges no se publican.

### Fase W4 — Acumulación, flujos de exchanges y movimientos repetidos (2026-12-16)

Script: `scripts/whales-daily.ts` (corre en cada pasada del robot). Las reglas están en `src/lib/whales-accumulation.ts`. No suma fuentes nuevas: usa PublicNode y CoinMarketCap (1 crédito por corrida), con los tokens ya verificados en W1–W3 y reunidos en `scripts/lib/whales-chains.ts`.

- **Foto diaria de saldos** (`data/whales/snapshots.json`, se guardan 35 días). Se toma una vez por día:
  - Ethereum y BNB Chain: hasta 300 wallets por cadena, las de mayor valor con categoría (US$100K o más), más las de la semana anterior, con un máximo de 400. Se releen por PublicNode (saldo nativo + `balanceOf` de cada token).
  - Solana: los saldos que el rastreador ya guarda de los mayores tenedores vigilados. Si no hubo transacciones nuevas, el saldo no cambió.
  - Bitcoin no tiene saldos por dirección (ver la fase Bitcoin).
- **Acumulación a 7 y 30 días** (`data/whales/accumulation.json`):
  - Se compara cada wallet con su foto más nueva de al menos 7 (o 30) días antes.
  - Se comparan **cantidades**, valuadas al precio de hoy, así que una suba de precio no se lee como compra. WETH cuenta como ETH y WBNB como BNB.
  - Las stablecoins (USDT, USDC, DAI, FDUSD) se muestran, pero no cuentan para la señal: tener más dólares no es comprar cripto.
  - Señal: "posible acumulación" o "posible venta" si el cambio es de al menos US$250K y de al menos el 5% de lo que tenía; si no, "estable". Sin una foto vieja, no hay señal.
- **Movimientos repetidos**: por wallet, cuántos movimientos de US$1M o más mandó a exchanges, retiró de exchanges u otros en 7 días, y a qué exchanges.
- **Flujos de exchanges** (`data/whales/exchange_flows.json`, se guardan 90 días): por día, cadena, exchange y moneda, cuánto entró (posible venta) y cuánto salió (posible acumulación), en movimientos de US$1M o más. Un movimiento entre dos exchanges cuenta en los dos. Uno entre wallets del mismo exchange no cuenta. Los días cubiertos por los archivos de movimientos (7 días) se recalculan en cada corrida; los más viejos quedan guardados.
- Prueba local (2026-12-16): foto de 130 wallets (68 de Ethereum, 9 de BNB Chain, 53 de Solana), 625 pedidos a PublicNode, 35 s. 119 wallets con categoría. La primera señal de 7 días aparece cuando haya una foto de una semana antes.

### Fase W5 — Portal `/whales` (2026-12-16)

Página `src/app/[locale]/whales/page.tsx` (es/en). Lee los datos al compilar con `src/lib/whales-data.ts`, que valida cada archivo con zod. Una cadena sin archivos todavía (antes de su primera corrida) simplemente no aparece. No suma fuentes nuevas.

- **Encabezado**: movimientos, volumen, monto enviado a exchanges y monto retirado de exchanges en las 24 horas previas a la última actualización. Los movimientos internos de un exchange no cuentan como enviados ni como retirados.
- **Movimientos en vivo**: los 200 más recientes de US$1M o más, con filtro por cadena y "solo con exchanges". Cada fila muestra cadena, hora UTC, cantidad, valor, origen → destino (nombre del exchange o dirección acortada) y tipo: "Hacia exchange · posible venta", "Desde exchange · posible acumulación", "Entre exchanges", "Interno de {exchange}", "Entre wallets", "Emisión" o "Quema". Lleva enlace a la transacción.
- **Wallets ballena**: cantidad por categoría y las 25 de mayor valor (Ethereum, BNB Chain y Solana), con sus 3 activos principales. Se aclara que puede haber wallets de exchanges o empresas que no publican sus direcciones.
- **Acumulación**: posible acumulación y posible venta a 7 días (fase W4) y movimientos repetidos con exchanges. Mientras no haya una foto de 7 días antes, se muestra la fecha en que aparece la primera comparación.
- **Flujos de exchanges**: por exchange, cuánto entró, cuánto salió y el neto en los últimos 7 días con datos, con barras diarias (desde 2 días de datos) y el neto por moneda.
- **Método y aviso**: se dice "posible", no se identifica a personas, se aclara que no es tiempo real (cada 2 horas) y que no es asesoramiento financiero.
- Los enlaces a exploradores (etherscan.io, bscscan.com, mempool.space, solscan.io) son solo enlaces: no se usa ninguna API de ellos.
- **Home**: bloque "Ballenas en 24 h" debajo del Radar (`src/components/whales/HomeWhales.tsx`). También se sumaron el botón "Ballenas" en el encabezado, el enlace en el pie y la entrada en el sitemap.

### Portal `/whales`: acumulación de la semana (2026-12-16)

Cuadro debajo de la portada, calculado en `src/lib/whales-weekly.ts` con los movimientos guardados (los últimos 7 días, de US$1M o más). No suma fuentes nuevas.

- **Por wallet y moneda:** lo que la wallet recibió menos lo que envió, en tokens y en dólares al precio del momento de cada movimiento. WETH cuenta como ETH y WBNB como BNB.
- **Qué queda afuera:** wallets de exchanges, contratos (pools, puentes) y las direcciones cero y de quema.
- **"Las ballenas que más acumularon":** wallets con US$1M o más de ganancia neta en monedas que no son dólares estables. Muestra cuánto vino directo de un exchange.
- **"Las monedas más acumuladas":** suma, por moneda, de lo que acumuló cada wallet de esa lista. Muestra cuántas ballenas la acumularon.
- **Dólares estables:** se muestran aparte, como total juntado o gastado.
- **Aviso:** recibir no siempre es comprar (puede ser un traspaso entre wallets del mismo dueño), y la página lo dice.
- **Descarga:** "Descargar CSV" arma el archivo en el navegador; no se envía nada.
- **Animación:** la escena del océano y la ballena de la home siguen moviéndose aunque el sistema pida reducir movimiento, por decisión del dueño del sitio. Es una animación lenta y decorativa.

### Fase W7 — más monedas (2026-12-16)

**AAVE y QNT (Ethereum).** Contratos `0x7fc66500c84a76ad7e9c93437bfc5ac33e2ddae9` (AAVE) y `0x4a220e6096b25eadb88358cb44068a3248254675` (QNT). Se verificaron `symbol()` y `decimals()` (18 en ambos) con `eth_call` en PublicNode. Los ids de CoinMarketCap (AAVE 7278, QNT 3155) se buscaron por dirección de contrato con `/v2/cryptocurrency/info?address=`. Se leen con los mismos registros `Transfer` que el resto de los tokens: no suman créditos de Alchemy. LINK y UNI ya estaban.

**BNB nativo (BNB Chain).** Las transferencias de BNB nativo no dejan registro. Por eso se leen de cada bloque completo en PublicNode, con `eth_getBlockByNumber` y transacciones completas, en tandas JSON-RPC de 20 bloques y 2 tandas a la vez (`scripts/lib/evm-block-scan.ts`).
- Prueba del 2026-12-16: se leyeron 4.000 bloques sin perder ninguno. PublicNode contestó 124 veces "too many requests" (HTTP 429); se esperó y se reintentó.
- Corrida local completa: 4.720 bloques en 3 minutos.
- Tiene su propio marcador (`nativeBlock` en `bsc_state.json`) y un tope de 12 minutos por corrida.
- Si una corrida no termina, la siguiente sigue desde el marcador. Si una corrida falla, el marcador no avanza.
- Si falla 6 corridas seguidas se pausa (`nativeFailures`), sin frenar la lectura de tokens. `WHALES_BSC_NATIVE=0` lo apaga.
- Solo se ven las transferencias directas de BNB, no las que hace un contrato por dentro.
- Costo: $0 y 0 créditos de Alchemy. Antes la única opción era Alchemy, por unos 24.000 créditos por corrida.

**HYPE (Hyperliquid, HyperEVM).** Cadena `hype`. Se leen los bloques completos de HyperEVM en PublicNode (`https://hyperliquid-rpc.publicnode.com`, `eth_chainId` = `0x3e7` = 999), con el mismo lector de bloques.
- Prueba del 2026-12-16: 2.000 bloques en 18 s, sin frenos.
- Corrida local: 7.200 bloques (2 horas) en 1,5 minutos, con 2 movimientos de 35.000 HYPE.
- Se descartó la RPC oficial `https://rpc.hyperliquid.xyz/evm`: acepta tandas de hasta 20 ("Exceeded max limit of 20"), pero limita a unas 100 consultas por minuto, y leer 2 horas tardaría más de una hora.
- Wallets de exchanges: las 12 direcciones de la red `HYPE` en la prueba de reservas de Binance, todas de HyperEVM. Por ejemplo `0xf977814e90da44bfa03b6295a0616a897441acec`, con 720.000 HYPE según `eth_getBalance`.
- **Límite:** el HYPE que está en HyperCore, la parte de trading de Hyperliquid, no tiene un listado público de transferencias. La API `info` solo da movimientos por usuario. Las wallets de Binance no tienen HYPE en HyperCore (`userNonFundingLedgerUpdates` vacío). Por eso esos movimientos no se ven.
- Id de CoinMarketCap: 32196, comprobado con una llamada real. Enlaces a hyperevmscan.io (solo enlaces, sin API).

**XRP: no se agrega (regla de uso comercial).** No hay una fuente gratis que permita uso comercial:
- Los servidores públicos de Ripple (s1/s2) aclaran que "no son para uso sostenido ni comercial" ([xrpl.org/public-servers](https://xrpl.org/docs/tutorials/public-servers)).
- xrplcluster.com está listado como no comercial.
- Los términos de Ankr prohíben la explotación comercial sin su permiso por escrito ([ankr.com/terms](https://www.ankr.com/terms/)).
- Alchemy y PublicNode no tienen XRP.

**XLM y SUI:** ver abajo (XLM agregado; SUI no).

**Robot:** nuevo paso `whales_hype`. El límite del trabajo pasó de 45 a 80 minutos, porque el BNB nativo puede sumar hasta 12 minutos por corrida.

**XLM (Stellar), agregado el 2026-12-16.** Cadena `xlm`. Desde el protocolo 23, cada pago de XLM también emite un evento `transfer` del contrato del activo nativo (`CAS3J7GYLGXMF6TDJBBYYSE3HQ6BBSMLNUQ34T6TZMYMW2EVH34XOWMA`), con los temas `["transfer", desde, hacia, "native"]`.
- **Fuente:** el método `getEvents` de la RPC de Stellar en Alchemy (`https://stellar-mainnet.g.alchemy.com/v2/<key>`; la red Stellar Mainnet se activó en la app). Se filtra por esos temas y se pagina con `cursor` (hasta 10.000 eventos por consulta). Alchemy no ofrece Horizon (`/ledgers` devuelve "Unsupported method").
- **Formato:** las direcciones y montos vienen en XDR base64 y se decodifican en `scripts/lib/stellar.ts`:
  - StrKey (SEP-23, CRC16-XModem); los pagos a una cuenta muxed (M…) se guardan en su cuenta G…;
  - el monto es i128 o un mapa con `amount`, en stroops (10^7 por XLM).
- **Costo:** 20 CU por consulta según la tabla de Alchemy ([compute-unit-costs](https://www.alchemy.com/docs/reference/compute-unit-costs)).
- **Prueba del 2026-12-16:** 1.440 ledgers (2 horas) con 226.982 pagos de XLM en 24 consultas, 480 CU y 19 s. Unas 12 corridas por día suman ≈175.000 CU por mes.
- **Comprobación:** las direcciones decodificadas coinciden con las wallets XLM que Binance publica en su prueba de reservas (37 direcciones únicas de la red `XLM`).
- **Topes y valuación:** como máximo 80 consultas y 4.320 ledgers por corrida. El id de CoinMarketCap es 512. No se valúan los saldos de las wallets.
- **Enlaces:** stellar.expert (solo enlaces, sin API).

**SUI: no se agrega por ahora.** Sui quitó su JSON-RPC (Alchemy responde "JSON-RPC has been removed on Sui as of Sui v1.82. Please migrate to gRPC."; PublicNode también) y solo queda gRPC ([Alchemy Sui gRPC](https://www.alchemy.com/docs/reference/sui-grpc-quickstart)). gRPC no tiene un listado de transacciones por dirección. Leer cada checkpoint (~4 por segundo) a 20 CU cada uno costaría ≈200 millones de CU por mes. Las suscripciones por streaming se cobran por volumen de datos, en un servicio pago. Opción gratis posible: consultar cada 2 horas el saldo de las wallets de Binance (42) y OKX (151) con `StateService/GetBalance`, a 20 CU cada una (≈1,4 M CU por mes). Eso mostraría cambios de saldo, no movimientos.

## Fase P1 — canal Premium de Telegram (2026-12-16)

**Envío:** se usa la Bot API de Telegram, método `sendMessage` con `parse_mode: "HTML"` y `link_preview_options.is_disabled` ([core.telegram.org/bots/api#sendmessage](https://core.telegram.org/bots/api#sendmessage)).
- Límite de 4.096 caracteres por mensaje; los mensajes se recortan por líneas antes de los 4.000.
- Si Telegram responde 429, se espera `retry_after` y se reintenta.
- Uso gratis, sin restricción comercial para bots.

**Secretos:** `TELEGRAM_BOT_TOKEN` (creado con @BotFather) y `TELEGRAM_CHAT_ID` (id del canal privado, `-100…`, que muestra `npm run telegram:chat-id` usando `getUpdates`). Van en `.env.local` y en GitHub Secrets. Sin ellos, el paso del robot no envía nada.

**Script:** `scripts/telegram-post.ts` corre en cada vuelta del robot, después de los datos. Usa solo datos del sitio: no hay fuentes nuevas, ni noticias externas, ni IA.

**Qué se publica:**
- **Alertas de ballenas (cada vuelta):**
  - entradas y salidas de exchanges desde US$5M;
  - movimientos entre wallets desde US$25M.
  - No cuentan las stablecoins, los movimientos internos de un exchange ni Bitcoin entre wallets, porque el vuelto de un pago parece un movimiento.
  - Calibrado con los datos del 2026-12-16: unas 28 alertas por día, agrupadas en un mensaje por vuelta.
  - No se publican movimientos de más de 12 h.
- **Diario (una vez por cada día UTC nuevo en los KPIs):**
  - quemas y recompras del día: `kpis.json` → `burn.lastDay`; si ese día no hubo quema, se usa `protocol_daily.json` → `buybacks`. LINK no entra porque es una reserva. Se omite lo menor a US$1.000.
  - resumen del mercado:
    - suben y bajan: los 52 tokens del Radar (`change24hPct`);
    - flujos netos a Binance y OKX del último día de `exchange_flows.json`;
    - qué entra o sale de HOT en el Radar (`*_history.json`).
- **Reportes de empresas:** se publican cuando una empresa HOT (las 4 bases) trae un `periodEnd` nuevo de la SEC.
- **Semanal (lunes):**
  - tokens HOT;
  - empresas HOT y las nuevas de la semana;
  - acumulación de ballenas de 7 días (`weeklyAccumulation`).

**Estado:** `data/telegram/state.json` guarda los ids de los movimientos ya publicados, el último día y la última semana publicados, y el período de cada empresa. No guarda nada personal. La primera vuelta con los secretos solo registra lo que ya existe, para no mandar mensajes atrasados. `npm run telegram:post -- --dry` muestra todos los mensajes sin enviar nada.

**Cambio en la acumulación semanal (sitio y canal):** en Bitcoin solo cuenta como acumulado lo que sale directo de un exchange. El vuelto de un pago va a una dirección nueva del mismo dueño y parecía una compra: con los datos del 2026-12-16, BTC figuraba con US$9.950 M en 802 wallets. Con el cambio queda en US$54 M en 15 wallets.

## Fase P2 — botón Premium y oferta (2026-12-16)

**Sin fuentes nuevas.** La oferta sale de `src/lib/premium.ts` y todo lo que muestra es real:
- precio normal US$10;
- precio de lanzamiento US$3, hasta el 31/01/2027 23:59 (hora de Argentina) o hasta ocupar 100 cupos, lo que pase primero;
- después, los nuevos miembros pagan US$10;
- quien entra a US$3 mantiene ese precio mientras renueve cada mes.

La cuenta regresiva apunta a esa fecha y no se reinicia. Los cupos ocupados se van a leer de los pagos reales en la fase P3; hasta entonces son 0.

**Botón oculto hasta tener pagos.** El botón solo aparece con `NEXT_PUBLIC_PREMIUM_ENABLED=true`. En el robot se compila con `"false"` hasta que los pagos funcionen. El formulario pide únicamente el usuario de Telegram (5–32 caracteres, letras, números y `_`, empezando con letra) y, por ahora, no envía nada.

## Fase P3 — pagos Premium con NOWPayments y entrada al canal (2026-12-16)

**NOWPayments.** Fuente: documentación oficial de la API, https://documenter.getpostman.com/view/7907941/2s93JusNJt, leída en el navegador porque la página arma el contenido con JavaScript.
- **Crear factura:** `POST https://api.nowpayments.io/v1/invoice` con el header `x-api-key`.
  - Se envía: `price_amount`, `price_currency: "usd"`, `order_id`, `order_description`, `ipn_callback_url`, `success_url` y `cancel_url`.
  - Sin `pay_currency`, el comprador elige la moneda en la página de la factura (`invoice_url`), que muestra el QR.
- **Avisos de pago (IPN):** llegan por POST a `ipn_callback_url` con el header `x-nowpayments-sig`. Esa firma es HMAC-SHA512, con la IPN Secret Key, sobre `JSON.stringify` del cuerpo con las claves ordenadas, también las de los objetos internos, como en su ejemplo de Node.js.
- **Estados:** waiting, confirming, confirmed, sending, partially_paid, finished, failed, refunded, expired. Damos acceso con confirmed, sending o finished, cuando los fondos del comprador ya están confirmados en la red. partially_paid no da acceso.
- **Monedas:** las monedas que se pueden usar para pagar se eligen en el panel de NOWPayments ("coins settings"). Conviene dejar solo redes baratas, porque el mínimo de pago depende de cada par de monedas.

**Telegram Bot API.** Fuente: https://core.telegram.org/bots/api y https://core.telegram.org/bots/features#deep-linking.
- **Webhook:** `setWebhook` con `secret_token`. Telegram lo devuelve en el header `X-Telegram-Bot-Api-Secret-Token`.
- **Link al bot:** `https://t.me/<bot>?start=<clave>`. La clave puede tener `A-Z a-z 0-9 _ -` y hasta 64 caracteres. El bot la recibe como `/start <clave>`.
- **Link de invitación:** `createChatInviteLink` con `member_limit: 1` y `expire_date` a 24 horas. El bot tiene que ser administrador con permiso para invitar.
- **Sacar a alguien del canal:** `unbanChatMember` lo saca y le permite volver a entrar más adelante. Con `only_if_banned: true` no hace nada a quien no está bloqueado.

**Cloudflare Pages Functions y Workers KV.** Fuente: https://developers.cloudflare.com/pages/functions/ (routing, bindings, pricing) y https://developers.cloudflare.com/kv/platform/limits/.
- **Rutas:** `functions/api/*.ts` se convierte en `/api/*`. El `_routes.json` se genera solo, así que las páginas estáticas no usan Functions.
- **Plan gratis de Functions:** 100.000 pedidos por día. Los archivos estáticos son gratis y no tienen límite.
- **Plan gratis de KV:** 100.000 lecturas y 1.000 escrituras por día. Cada pago escribe 2 o 3 claves.
- **Configuración:** el KV se conecta en Settings → Bindings con el nombre `PREMIUM`, y las variables en Settings → Variables and Secrets.

**Cómo funciona.** El código está en `src/lib/premium-server.ts`.
- **Factura sin guardar nada:** el `order_id` lleva el idioma, una clave al azar y el usuario de Telegram. Así no hace falta guardar nada hasta que alguien paga.
- **Al pagar:** el IPN firmado guarda el pedido una sola vez y suma 30 días a la membresía.
- **Precio:** quien pagó US$3 lo mantiene si renueva hasta 3 días después del vencimiento.
- **Cupos de lanzamiento:** se cuentan al pagar a US$3 por primera vez. `/api/offer` los muestra.
- **Robot:** cada 2 horas llama a `/api/sweep`, que avisa 3 días antes del vencimiento y saca del canal a quien venció.
- **Botón Premium:** aparece con la variable del repositorio `PREMIUM_ENABLED=true`.
- **Prueba local:** se probó todo con `wrangler pages dev`, KV local y un servidor que imita a NOWPayments y a Telegram. Se probaron la firma válida e inválida, el aviso repetido, el usuario equivocado, el link de un solo uso, `/estado`, el barrido y la renovación al mismo precio.

## Canal Premium: noticias globales (2026-12-18)

| Dato | Fuente | Detalle |
| --- | --- | --- |
| Noticias importantes del día | Wikipedia en inglés, `Portal:Current_events/<año>_<Mes>_<día>` vía `https://en.wikipedia.org/w/api.php?action=parse&page=<título>&prop=wikitext&format=json&formatversion=2` | Los editores listan los hechos notables de cada día con un enlace a la fuente. Licencia del texto: CC BY-SA 4.0 (verificado con `meta=siteinfo&siprop=rightsinfo`); se permite uso comercial citando la fuente y enlazando la licencia, lo que hace el pie del mensaje. Se toman hasta 5: primero Business and economy, después International relations, Politics and elections, Armed conflicts and attacks, Disasters and accidents, Science and technology, Health and environment y Law and crime (deportes y cultura quedan afuera). El portal en español ya no tiene una lista por día (revisado el 2026-12-18). |

Los mensajes del canal pasaron a inglés por pedido del usuario (2026-12-18).

## SYRUP (Maple Finance) — 2026-12-22

- **Token:** SYRUP, ERC-20 on Ethereum, `0x643C4E15d7d62Ad0aBeC4a9BD4b001aA3Ef52d66` (symbol and `totalSupply()` read on-chain: 1,267,875,000). CoinMarketCap id 33824 (map endpoint, symbol SYRUP, same contract). Price `coingecko:syrup` on coins.llama.fi (history from 2024-11-13). DefiLlama protocol `maple` (fees, revenue).
- **Issuance (exact, Alchemy `alchemy_getAssetTransfers`):** transfers from 0x0. Genesis 2024-09-12: 1,000M to the MPL migrator `0x9c9499…8f2c` and 154.9M to `0xa9466e…0b19` (a Maple contract). Later mints, all to `0xa9466e…`: 2025-01-08 15.4M, 2025-03-12 10.4M, 2025-05-06 8.9M, 2025-07-03 76.1M (netted: the migrator burned the same 76.1M that day), 2025-07-10 10.6M, 2025-10-15 15.9M, 2026-04-22 28.6M, 2026-10-09 23.2M. Burns: only ~2 SYRUP of dust in Nov 2025.
- **Buybacks (official, monthly):** the "SYRUP token buybacks by month" table at https://maple.finance/transparency/syrup (server-rendered HTML; month, USD, SYRUP acquired, average price), parsed by `scripts/fetch-syrup.ts`. Maple does not publish the Syrup Strategic Fund wallet (its MIP-019 forum thread returns 403 to fetchers), so buybacks are not read on-chain. Bought SYRUP stays in the SSF; it is not burned.
- **Monthly revenue:** MIP-021 (live 2026-07-13, per Maple's Q3 2026 update) spends 10% of the month's revenue below $1.5M, 20% from $1.5M to $2.0M and 30% above. Revenue = buyback ÷ share in the matching tier; it reproduces Maple's stated July ($1.37M) and August ($1.47M) 2026 revenue. DefiLlama's daily revenue for `maple` does not match Maple's monthly figures (e.g. July 2026: $1.02M), so it is only used for the 24h cards and the revenue chart.
