# TinySub hoạt động thế nào

Ghi chú để nắm nhanh: tiếng trong tab đi qua những bước nào thì thành phụ đề và bản dịch, dùng thuật toán gì, các từ chuyên môn nghĩa là gì. Cấu trúc code và các tiến trình của Chrome nằm ở [ARCHITECTURE.md](ARCHITECTURE.md).

Mọi bước đều chạy trên máy người dùng. Mạng chỉ dùng để tải mô hình lần đầu.

## Nhìn nhanh

```mermaid
flowchart TD
  A["Tiếng của tab, thường 48 kHz"] --> B["1. Đổi về 16 kHz, chia đoạn 40 ms"]
  B --> C{"Chọn Auto?"}
  C -- Có --> D["2. TinyLID đoán đang nói tiếng gì"]
  C -- Không --> E["3. TinyASR nghe ra chữ"]
  D -- "phát lại phần đã nghe" --> E
  E --> F["4. Chốt câu theo nhịp dừng"]
  F --> G["5. Giữ chữ ổn định"]
  G --> H["6. Chia trang: phụ đề gốc"]
  G --> I["7. Gom câu rồi dịch: dòng dịch"]
  F --> J["8. Lưu từng câu vào lịch sử"]
```

## Từng bước

### 1. Lấy và chuẩn bị âm thanh

- Chrome cho TinySub nghe bản sao tiếng của tab; người dùng vẫn nghe video bình thường.
- Các kênh được trộn thành một. Âm thanh được lọc nhẹ rồi đổi về 16.000 mẫu mỗi giây, mức mà mô hình được huấn luyện.
- Chia thành đoạn 40 ms (640 mẫu) để gửi dần cho bộ nhận diện.

Tiếng quá nhỏ (dưới -30 dB, ví dụ khi vặn nhỏ âm lượng của video) được **tự tăng lên**, tối đa 40 dB, vì mô hình bỏ mất lời ở mức đó. Âm lượng bình thường giữ nguyên. Bạn không nghe thấy khác gì: chỉ bản gửi cho mô hình được tăng.

Code: `public/pcm-passthrough.worklet.js`, `src/extension/offscreen-audio.ts`, `src/domain/pcm-resampler.ts`, `src/domain/quiet-speech-booster.ts`

### 2. Đoán ngôn ngữ (chỉ khi chọn Auto)

Việc này do **TinyLID** làm, một mô hình nhỏ riêng (khoảng 4 MB), không phải TinyASR. Mỗi ngôn ngữ dùng một gói TinyASR (một số gói gồm vài ngôn ngữ), nên phải biết đang nói tiếng gì thì mới chọn được gói.

Cứ 2 giây đoán một lần. Nghe càng lâu thì mức chắc chắn cần có càng thấp:

| Đã nghe | Chốt khi chắc chắn ít nhất |
|---|---|
| Dưới 4 giây | 90% |
| Từ 4 giây | 60% |
| Từ 6 giây | 40% |
| 8 giây | Chốt luôn kết quả tốt nhất |

Phần đã nghe trong lúc đoán được giữ lại và phát lại cho TinyASR, nên không mất câu đầu.

Code: `src/engine/lid-audio-buffer.ts`, `src/engine/tinylid-wasm.bridge.ts`

### 3. Nghe ra chữ

TinyASR nghe hai lượt song song:

- **Lượt nhanh** nghe tới đâu ra chữ tới đó, nhưng hay sai. Phần này gọi là `tail`. Máy chậm thì lượt này tự tắt.
- **Lượt kỹ** nghe lại cả phần đang dở để sửa cho đúng. Phần này gọi là `open`.

Câu đã xong thì được **chốt** (`commit`) và không đổi nữa. Lượt kỹ tự giãn ra khi máy chậm để không bị dồn việc.

Phụ đề trực tiếp dùng cách tìm nhanh (beam 1). Tệp → SRT không cần kịp giờ nên dùng cách tìm kỹ (beam 4).

**Tệp → SRT** có thêm ba bước riêng:

1. **Đọc tệp từng đoạn.** Thư viện Mediabunny đọc dần, mỗi khối 30 giây được đổi về 16 kHz rồi bỏ bản gốc. Đo ngày 2027-01-02 với tệp 1 giờ: đọc cả tệp một lần tốn thêm 5 tới 6 GB bộ nhớ, đọc từng đoạn khoảng 0,3 GB. Định dạng thư viện chưa đọc được thì quay về cách đọc cả tệp.
2. **Chia dòng.** Gom chữ thành câu trước. Câu dài thì thử các cách chia và chọn cách có các dòng đều nhau nhất, ưu tiên cắt sau dấu phẩy hoặc chỗ nghỉ.
3. **Giữ bản nháp.** Chỉ chữ và tên tệp được lưu trên máy, không lưu tệp. Cửa sổ ẩn danh thì không lưu gì.

Code: `src/engine/audio-file-decoder.ts`, `src/domain/subtitle-line-packer.ts`, `src/domain/studio-draft.ts`

Code: `src/engine/tinyasr-worker.controller.ts`, `src/engine/live-recognizer.ts`, `src/engine/tinyasr-wasm.bridge.ts`

### 4. Nhịp dừng: khi nào coi là hết câu

VAD báo từng khoảnh khắc là tiếng nói hay im lặng. Khi bắt đầu im:

| Im được | Chuyện gì xảy ra |
|---|---|
| 0,24 giây | Mô hình đoán: người nói đã nói xong ý chưa? |
| 0,48 giây | Nếu đã xong: chốt câu. Nếu chưa: đoán lại lần nữa, lần này xong thì chốt |
| 3 giây | Chốt luôn, không đoán nữa |

Người nói mở miệng lại trước khi chốt thì coi như câu vẫn tiếp tục và đếm lại từ đầu.

Nói liên tục không nghỉ thì có hai cách chốt khác:

- Đã thấy dấu hết câu và câu sau đã bắt đầu được ít nhất 1,5 giây.
- Phần đang dở dài quá 20 giây mà không có dấu câu: cắt ở chỗ nghỉ dài nhất.

**Riêng tiếng Nhật** có thêm một quy tắc của TinySub. Người nói liên tục làm phần đang dở dài 20–40 giây, và lượt kỹ bỏ mất nguyên câu đã nghe đúng. Vì vậy:

- Từ giây thứ 4, tìm chỗ hạ giọng dài ít nhất 0,2 giây để cắt.
- Lúc đầu chỉ cắt ở chỗ nghỉ rất rõ (nhỏ hơn giọng nói 25 dB), tới giây thứ 9 thì 12 dB là đủ.
- Giây thứ 11 thì cắt luôn.
- Chưa có chữ nào thì không cắt.

Cắt ngắn không áp dụng cho tiếng khác vì đo thấy không có lợi, tiếng Việt còn kém đi.

Code: các mốc im lặng nằm trong TinyASR; quy tắc tiếng Nhật ở `src/domain/speech-window.ts`

### 5. Giữ chữ ổn định

Mỗi lần nghe lại, vài từ cuối hay bị đổi. Nếu hiện hết thì chữ nhảy liên tục, nên TinySub:

- So hai lần đoán liên tiếp, từ nào giống nhau thì cho hiện.
- Giữ lại tối đa 1 từ cuối chưa chắc (2 từ với tiếng viết liền như Nhật, Trung, Thái).
- Bỏ dấu chấm tạm ở cuối phần đang đoán.

Code: `src/domain/open-word-stabilizer.ts`, `src/domain/caption-pipeline.ts`

### 6. Hiện phụ đề gốc

- Mỗi lúc chỉ một câu. Câu cũ ở lại tới khi câu mới có ít nhất 3 từ.
- Một trang tối đa 72 ký tự Latin hoặc 32 ký tự Nhật, Hàn, Trung. Dài hơn thì sang trang, ưu tiên cắt ở dấu phẩy.
- Hai từ cách nhau từ 1,2 giây cũng coi là hết câu.

Code: `src/domain/live-caption.ts`

### 7. Dịch lúc đang phát

Không đợi hết câu mới dịch. Mỗi câu được dịch nhiều lần khi nó dài thêm:

| Khi nào dịch | Việt, Anh… | Nhật, Hàn, Trung |
|---|---|---|
| Lần đầu | Đủ 5 từ | Đủ 9 chữ |
| Dịch lại khi câu dài thêm | 6 từ | 12 chữ |
| Dịch lại nếu vừa tới dấu phẩy | 4 từ | 7 chữ |
| Cắt câu quá dài | 240 ký tự | 48 ký tự (Hàn: 90) |

Hết câu thì dịch lại cả câu. Không có chữ mới trong 1,2 giây thì dịch nốt phần còn dở, trừ khi mới có một từ lẻ. Mỗi lúc chỉ dịch một bản; bản nháp cũ của cùng câu bị thay bằng bản mới.

Dịch xong chưa chắc hiện ngay. Dòng dịch đi qua một bước giữ nhịp để kịp đọc:

- **Giấu 2 từ cuối của bản nháp**, vì chỗ đó hay đổi nhất khi câu dài thêm. Hết câu, hoặc không có chữ mới trong 2,2 giây, thì hiện đủ.
- **Chỉ nối dài dòng đang hiện.** Chữ đã hiện chỉ bị viết lại khi hai bản nháp liên tiếp khớp nhau, hoặc khi hết câu.
- **Giữ câu đang hiện 0,5–0,8 giây** rồi mới sang câu sau, tính theo số chữ mới, vì lúc đó dòng gốc đã sang câu khác. Các trang của cùng một câu dài thì giữ 0,8–1,5 giây. Khi nhiều câu đang chờ thì giữ ngắn hơn nữa (tối đa 0,6 và 1 giây), và chỉ cho chờ tối đa 4 trang.
- **Bản dịch dài thì chia trang**, mỗi trang tối đa 130 ký tự để vừa 2 dòng. Nhờ vậy câu gốc được dịch trọn, không bị cắt đôi rồi dịch từng nửa.
- **Hai dòng đi cùng nhau.** Lời gốc luôn hiện ngay, không chờ bản dịch. Dòng dịch còn ở câu cũ quá 0,8 giây thì mờ đi cho tới khi có bản dịch mới.

Chữ to dần theo chiều cao video, gấp 1,6 lần ở 1080p. Chỗ đã kéo khung được nhớ theo tỉ lệ video, nên vào toàn màn hình vẫn đúng chỗ.

Hai bộ dịch:

- **Nhanh** (mặc định): bộ dịch có sẵn của Chrome. Hai thứ tiếng không có tiếng Anh thì phải đi vòng qua tiếng Anh, ví dụ Nhật → Anh → Việt.
- **AI**: Gemini Nano có sẵn trong Chrome. Chỉ dùng khi tiếng gốc là Anh, Nhật, Pháp, Đức, Tây Ban Nha; không dùng được hoặc quá 8 giây thì quay về Nhanh.

Code: `src/domain/live-clause-tracker.ts`, `src/domain/translation-pacer.ts`, `src/domain/translation-pages.ts`, `src/domain/bilingual-sync.ts`, `src/domain/overlay-geometry.ts`, `src/extension/live-translator.ts`, `src/engine/translator.service.ts`

### 8. Lịch sử

Mỗi câu đã chốt thành một mục, kèm giây của video lúc câu đó **được nói**, nên bấm vào là nhảy đúng chỗ. Tab ẩn danh thì không lưu xuống máy.

Trên web phim, video thường nằm trong khung nhúng. Khung cùng trang thì tua được luôn. Khung của trang khác thì Side Panel hỏi xin phép một lần; quyền này chỉ dùng để đọc vị trí và điều khiển video (tua, và phát hay dừng khi luyện nói). Câu ghi trước khi cho phép thì không tua được.

Code: `src/domain/cue-builder.ts`, `src/domain/audio-clock.ts`, `src/extension/transcript-recorder.ts`, `src/domain/embedded-player.ts`, `src/extension/player-frames.ts`

**Nghe lại một câu.** Bấm mốc giờ ▶ thì video phát đúng câu đó rồi dừng. TinySub nhớ chỗ đang xem và ngưng nghe trong lúc này, nên câu cũ không bị ghi thêm lần nữa. Bấm phát trên video hoặc "Tiếp tục từ 04:05" trong Side Panel thì về chỗ cũ. Nếu bạn tự kéo video lùi lại thì phụ đề vẫn hiện trên video, nhưng đoạn đã có trong lịch sử không được ghi thêm. Phần này dùng chung bộ điều khiển với Luyện nói.

### 9. Luyện nói

Bấm **Luyện nói** ở một câu trong tab Trực tiếp thì video dừng và khung luyện mở ra. Từ đó không có gì tự chạy, người học bấm gì thì chạy nấy:

- **Thu âm** rồi **Dừng thu**. Quên bấm dừng thì tự dừng sau 30 giây. Cả lượt im lặng thì nhắc thu lại.
- **Nghe câu gốc**: video phát câu đó một lần, sớm hơn 0,4 giây để không mất âm đầu và muộn hơn 0,3 giây, rồi dừng.
- **Nghe giọng mình**: phát bản thu vừa rồi. So bằng tai, TinySub không chấm đúng sai.
- **Xem máy nghe được gì**: TinyASR nghe bản thu rồi viết ra chữ để tham khảo.

Cách chạy phía sau:

- **Câu dài hơn 6 giây** được chia đoạn lúc chốt câu, ưu tiên dấu phẩy rồi tới chỗ nghỉ hơi. Câu lưu từ bản cũ không có đoạn nên luyện cả câu.
- **TinySub ngưng nghe** và ẩn phụ đề trên video, nên câu nghe lại không bị ghi thêm vào lịch sử. 3 giây đầu gửi im lặng để câu đang nghe dở được chốt.
- **Thoát hoặc đóng Side Panel** thì video về chỗ cũ, tốc độ cũ. Bấm phát trên video cũng về chỗ cũ. Chỉ khi người xem tự tua thì video mới ở chỗ họ chọn.
- **Micro** chỉ bật từ lúc bấm Thu âm tới lúc bấm Dừng thu. Chưa có quyền thì mở một tab TinySub nói rõ micro dùng để làm gì rồi mới hỏi. Chọn “Cho phép lần này” thì Chrome quên quyền ngay khi tab đó đóng, nên TinySub nhắc chọn “Cho phép mỗi khi truy cập trang web”.
- **Chỉ giữ bản thu gần nhất, trong bộ nhớ.** Thu lại, sang câu khác, thoát hoặc đóng Side Panel là mất. Không ghi ra ổ đĩa, không gửi đi đâu.

**Giọng từ micro được xử lý như sau**, tất cả ngay trên máy:

1. **Chrome lọc trước.** TinySub bật hai bộ xử lý có sẵn của Chrome: lọc ồn (`noiseSuppression`) và tự chỉnh to nhỏ (`autoGainControl`). Đo ngày 2027-01-02 với tiếng nói trộn tiếng ồn đều: tiếng nền giảm khoảng 18 dB, giọng nói gần như giữ nguyên. Chưa đo với nhạc hay tiếng người khác nói gần đó.
2. **Không khử tiếng vọng** (`echoCancellation` tắt), vì video đang dừng lúc thu nên không có tiếng loa lọt vào.
3. **Tìm đoạn có giọng.** Chia bản thu thành khung 30 ms rồi đo độ to (RMS) từng khung. Mức nền là độ to của nhóm 20% khung nhỏ tiếng nhất. Khung nào to gấp 3 lần nền thì tính là có giọng; ngưỡng luôn nằm trong khoảng 0,01–0,03 để phòng quá im hoặc nói liền cả lượt không bị tính sai.
4. **Im lặng hay không.** Tổng thời gian có giọng dưới 0,25 giây thì coi là chưa nói, và nhắc thu lại.
5. **Cắt và tăng tiếng.** Bỏ khoảng lặng ở hai đầu, chừa 0,2 giây trước và 0,3 giây sau. Nói nhỏ thì lúc phát lại tăng tối đa 4 lần.

Bước 3 tới 5 chỉ tính toán đơn giản, không dùng mô hình nào. 
**Máy nghe được.** Chỉ khi người học bấm, một bộ TinyASR riêng (tìm kỹ, beam 4) nghe phần có giọng của bản thu. Nó đóng lại khi thoát luyện và không đụng tới phụ đề trực tiếp.

TinySub chỉ hiện chữ, không tô từ đúng sai và không cho điểm. Lý do: đo ngày 2027-01-02 trên 700 câu tiếng Anh do người lớn Trung Quốc đọc (speechocean762, có chuyên gia chấm từng từ), máy không nghe ra 74% số từ đọc sai, nhưng cũng không nghe ra 11% số từ đọc đúng. Trong các từ máy không nghe ra, chỉ 41% là đọc sai thật, và 34% số câu đọc đúng hết vẫn có ít nhất một từ bị nghe nhầm.

Phần điều khiển video chạy ngay trong khung có video nên dừng đúng lúc hết câu, kể cả khi khung đó thuộc trang khác.

Code: `src/domain/practice.ts`, `src/domain/line-splitter.ts`, `src/domain/voice-clip.ts`, `src/engine/voice-recorder.ts`, `src/engine/take-recognizer.ts`, `src/extension/practice-player.ts`, `src/extension/practice-mute.ts`, `src/ui/sidepanel/use-practice.ts`, `src/ui/sidepanel/voice-take.ts`

### 10. Bấm vào từ xem nghĩa

Có cho câu tiếng Anh và tiếng Nhật, nghĩa tiếng Việt. Phần dưới nói về tiếng Anh, tiếng Nhật ở mục 11. Bấm vào từ thì một khung nghĩa nổi lên cạnh từ đó, không đẩy câu nào đi chỗ khác. Khung gồm hai phần lấy từ hai nguồn khác nhau.

**Nghĩa trong câu**, do bộ dịch có sẵn của Chrome đoán:

1. Đặt từ vào ngoặc kép rồi dịch cả câu: `Look after the "dam"` thành `Trông coi "con đập"`. Chữ trong ngoặc của bản dịch là nghĩa.
2. Nếu mất ngoặc, chữ trong ngoặc dài hơn 4 tiếng hoặc ôm luôn từ bên cạnh, thì dùng bản dịch riêng của từ đó.
3. Cả hai đều không cho biết gì thì không hiện, chỉ còn phần từ điển.

**Trong từ điển**, lấy từ gói đi kèm app (khoảng 122 nghìn mục, 2,5 MB, từ Wiktionary tiếng Việt):

1. Gói chia theo chữ cái đầu, tra chữ nào mới đọc tệp đó.
2. Tìm đúng từ trước. Dạng chia thì về từ gốc (“went” về “go”), không có sẵn thì thử bỏ đuôi (“stopped” về “stop”).
3. Nghĩa khớp với nghĩa trong câu đứng đầu. Từ là dạng chia của động từ thì nghĩa động từ đứng trước danh từ.

**Chất lượng**, đo ngày 2027-01-02 trên 100 từ lấy từ lời nói trong video YouTube thật, chấm bằng tay: 83 từ có nghĩa trong câu đúng, 92 từ có trong từ điển. Nghĩa trong câu hiện sau khoảng 0,1 giây. Vì cứ 6 từ thì có khoảng 1 từ sai, khung luôn ghi “Máy đoán, có lúc chưa đúng”.

**Chưa làm được:** cụm nhiều từ như “give up” chỉ tra được từng từ. Vài từ thông dụng như “table” chưa có nghĩa trong Wiktionary tiếng Việt, khi đó chỉ có nghĩa trong câu.

**Lưu từ.** Nút Lưu từ cất từ gốc, nghĩa trong câu, 3 nghĩa từ điển, câu gốc, câu dịch, tên video và mốc giờ.

- Gặp lại từ đó ở câu khác thì gộp vào cùng một mục, giữ 3 câu gần nhất.
- Kho từ tách riêng khỏi lịch sử phiên, nên xóa phiên không mất từ. Gỡ TinySub thì mất, vì mọi thứ nằm trên máy.
- Tối đa 1.000 từ. Đầy thì báo, không tự xóa từ cũ. Cửa sổ ẩn danh thì không lưu.
- Xem lại ở tab Phiên trước, mục Từ đã lưu. Bấm Che nghĩa để tự nhớ rồi mở từng từ. Xóa nhầm thì có 10 giây để hoàn tác.
- Tải về được trang HTML để in, CSV cho Excel, hoặc tệp cho Anki.
- Tệp Anki: trong Anki chọn File, rồi Import. Anki tự tạo bộ thẻ TinySub, mặt trước là từ kèm phát âm, mặt sau là nghĩa và câu ví dụ. Nhập lại thì cập nhật, không trùng thẻ. Cần Anki 2.1.54 trở lên.

**Phát âm.** Nút loa đọc từ bằng giọng tiếng Anh cài sẵn trong máy, ưu tiên giọng Mỹ, chậm hơn nói thường một chút. Giọng chạy trên mạng bị bỏ qua vì nó gửi chữ ra ngoài; máy không có giọng nào thì không hiện nút loa.

Bộ dịch để tra từ tách riêng với bộ dịch phụ đề. Không có từ nào được gửi ra ngoài.

Code: `src/domain/word-lookup.ts`, `src/engine/dictionary.ts`, `src/engine/word-translator.ts`, `src/ui/sidepanel/word-lookup.ts`, `src/ui/sidepanel/use-word-popup.ts`, `src/domain/saved-words.ts`, `src/domain/saved-words-export.ts`, `src/ui/sidepanel/use-saved-words.ts`, `src/engine/word-speaker.ts`, `scripts/build-dictionary.mjs`

### 11. Bấm vào từ tiếng Nhật

Dùng chung khung nghĩa với tiếng Anh, nhưng cách tìm từ khác hẳn vì tiếng Nhật viết liền.

1. **Cắt câu thành mảnh bấm được** bằng bộ tách từ có sẵn của Chrome. Dạng chia bị cắt vụn: 食 | べら | れ | なか | っ | た.
2. **Ghép lại khi bấm.** Từ chỗ bấm lùi về trước 2 mảnh, gặp đuôi toàn hiragana thì lùi tiếp tới chữ Hán. Từ đó lấy đoạn dài nhất có trong từ điển, lặp lại cho tới chỗ được bấm.
3. **Đưa về từ gốc.** Bỏ dần từng đuôi: 食べられなかった, 食べられない, 食べられる, 食べる. Mỗi bước có nhiều cách đoán, từ điển chỉ nhận cách đoán có thật và đúng kiểu chia.
4. **Trùng chữ thì chọn** cách viết thông dụng hơn. 人 đứng sau số thì là từ đếm.
5. **Nghĩa tiếng Việt.** Dịch cả câu sang tiếng Anh với từ được đánh dấu, chọn nghĩa trong từ điển có chữ xuất hiện trong bản dịch đó, không có thì lấy nghĩa đầu. Chữ tiếng Anh được đánh dấu mà khớp với nghĩa đó thì lấy bản dịch của nó trong câu, vì "sink" đứng một mình bị dịch thành "chìm xuống" thay vì "bồn rửa". Không khớp thì dịch hai cách nói đầu của nghĩa ấy.
6. **Nghĩa tiếng Anh** của từ điển luôn hiện ở dưới để đối chiếu, vì bản dịch có lúc sai.

**Từ điển** là JMdict, khoảng 220 nghìn mục, 9,9 MB, chia 128 phần theo chữ đầu. Mỗi lần bấm đọc vài phần rồi giữ lại. Gói không nằm trong git; tạo hoặc cập nhật bằng `pnpm dictionary:ja`. Giấy phép đòi dữ liệu phải được cập nhật đều, nên chạy lệnh đó trước mỗi lần đóng gói.

**Chất lượng**, đo ngày 2027-01-02 trên 4.067 từ, so với bộ phân tích tiếng Nhật Sudachi: 98% có trong từ điển, 96% đúng từ gốc, 98% danh từ đúng cách đọc. Nghĩa trong câu chấm bằng tay trên 100 từ mới lấy từ phụ đề video YouTube: nghĩa tiếng Việt đúng 86 từ, nghĩa tiếng Anh đúng 96 từ. Một người chấm nên chỉ là ước lượng.

**Lưu từ** dùng chung danh sách với tiếng Anh, kèm cách đọc. Cùng chữ mà khác cách đọc là hai từ: 辛い đọc からい là cay, đọc つらい là khổ. Từ lưu trước khi có tiếng Nhật được coi là tiếng Anh.

**Phát âm** bằng giọng tiếng Nhật cài trên máy. TinySub đưa kana cho giọng đọc để nó không đoán sai chữ Hán; đổi lại, trọng âm của vài từ đồng âm có thể lệch. Máy chưa có giọng thì nút loa chỉ cách cài.

**Tải về.** Trang in và CSV có thêm cách đọc. Thẻ Anki có chữ và giọng đọc ở mặt trước, cách đọc ở đầu mặt sau.

**Chưa làm được:** tên riêng, và từ bị nghe nhầm thì tra ra cũng sai.

Code: `src/domain/japanese-forms.ts`, `src/domain/japanese-words.ts`, `src/domain/japanese-meaning.ts`, `src/engine/japanese-dictionary.ts`, `src/engine/japanese-word-translator.ts`, `scripts/build-japanese-dictionary.mjs`

## Thuật ngữ

| Từ | Nghĩa |
|---|---|
| **ASR** | Nhận diện giọng nói: biến tiếng nói thành chữ. TinyASR là mô hình làm việc này |
| **LID** | Nhận diện ngôn ngữ: đoán đang nói tiếng gì. TinyLID làm việc này |
| **VAD** | Phát hiện tiếng nói: phân biệt lúc có người nói với lúc im lặng hoặc chỉ có tiếng động. Không biết người ta nói gì. TinySub dùng mô hình Silero VAD |
| **Đoán hết lượt nói** (end-of-turn) | Phần của TinyASR đoán người nói đã xong ý hay chỉ ngừng lấy hơi |
| **kHz** | Nghìn mẫu âm thanh mỗi giây. 16 kHz là đủ cho giọng nói |
| **dB** | Đơn vị đo to nhỏ. Kém 25 dB là nhỏ hơn rất rõ |
| **RMS** | Độ to trung bình của một đoạn âm thanh ngắn |
| **Giải mã** (decode) | Một lần mô hình nghe một đoạn rồi viết ra chữ |
| **Beam** | Số phương án giữ lại khi giải mã. Beam 1 nhanh nhất; beam 4 kỹ hơn và chậm hơn |
| **Chốt** (commit) | Câu đã xong, không sửa nữa |
| **`open` / `tail`** | Chữ chưa chốt: `open` từ lượt kỹ, `tail` từ lượt nhanh |
| **WASM** | Cách chạy chương trình nặng ngay trong trình duyệt. TinyASR chạy bằng WASM |
| **WER** | Tỉ lệ từ bị sai, thiếu hoặc thừa so với bản mẫu. Càng thấp càng tốt |
| **CER** | Giống WER nhưng tính theo từng chữ; dùng cho tiếng Nhật, Hàn, Trung |
| **chrF** | Điểm bản dịch giống bản người dịch, 0–100. Càng cao càng tốt |
| **Độ trễ** | Từ lúc nói xong một từ tới lúc từ đó hiện trên màn hình |

## Đo chất lượng

Lệnh `pnpm bench`. Từng mục đo gì, đọc kết quả ra sao và dữ liệu lấy từ đâu: [bench/README.md](../bench/README.md). Số đã lưu theo phiên bản ở `bench/results/`. Âm thanh và mô hình tải về nằm trong `.bench-cache/`, không đưa lên GitHub.

## Khi muốn chỉnh

| Muốn đổi | Sửa ở |
|---|---|
| Tiếng nhỏ tới đâu thì tăng, tăng bao nhiêu | `src/domain/quiet-speech-booster.ts` |
| Phụ đề dài ngắn, lúc nào sang trang | `src/domain/live-caption.ts` |
| Chữ nhảy nhiều hay hiện chậm | `src/domain/open-word-stabilizer.ts` |
| Dịch sớm hay muộn, dịch lại mấy lần | `LATIN_LIMITS`, `CJK_LIMITS` trong `src/domain/live-clause-tracker.ts` |
| Dòng dịch ở lại bao lâu, giấu mấy từ cuối | Các hằng số đầu file `src/domain/translation-pacer.ts` |
| Mỗi trang bản dịch dài bao nhiêu | `src/domain/translation-pages.ts` |
| Cắt câu tiếng Nhật | `SPEECH_WINDOW_RULES` trong `src/domain/speech-window.ts` |
| Lọc ồn micro | `MIC_OPTIONS` trong `src/engine/voice-recorder.ts` |
| Nói nhỏ tới đâu thì coi là im lặng, cắt hai đầu bao nhiêu | Các hằng số đầu file `src/domain/voice-clip.ts` |
| Nghĩa trong câu dài tối đa bao nhiêu | `MAX_MEANING_SYLLABLES` trong `src/domain/word-lookup.ts` |
| Lưu được mấy từ, mỗi từ mấy câu | `MAX_SAVED_WORDS`, `MAX_EXAMPLES` trong `src/domain/saved-words.ts` |
| Mỗi từ trong từ điển có mấy nghĩa | `MAX_SENSES` trong `scripts/build-dictionary.mjs`, rồi chạy lại script |
| Đoán ngôn ngữ nhanh hay chắc | `src/engine/lid-audio-buffer.ts` |

Đổi con số nào cũng nên chạy `pnpm bench` trước và sau.
