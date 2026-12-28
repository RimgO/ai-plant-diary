# ガジュサマ育成帳 (ai-plant-diary)

ガジュマルの写真・水やり・植え替えを記録し、WxBeacon2 の気温と過去の履歴から次の水やりと植え替えの時期をすすめるページです。

- 育成帳: https://rimgo.github.io/ai-plant-diary/
- WxBeacon2 の読み取りだけ: https://rimgo.github.io/ai-plant-diary/wxbeacon-reader.html

## データの保存先

記録と写真は、開いているブラウザの中 (IndexedDB) にだけ保存されます。サーバーには送信しません。別の端末へは「バックアップを保存」と「バックアップを読み込む」で移します。バックアップには写真が入るので、このリポジトリには置かないでください。

## WxBeacon2

Web Bluetooth を使うため、Mac・Windows・Android の Chrome で動きます。iPhone のブラウザは非対応なので、室温を手で入力します。

## ファイル

- `index.html` 画面と、水やり・植え替えの判断
- `store.js` ブラウザ内の保存とバックアップ
- `wxbeacon.js` WxBeacon2 の履歴の読み取り
- `wxbeacon-reader.html` 単体の読み取りページ
