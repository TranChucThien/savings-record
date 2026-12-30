# Saving Record

Web app ghi lại tài sản theo thời gian: **ngân hàng**, **vàng** (số chỉ × giá/chỉ) và **cổ phiếu** (số lượng × giá hiện tại). Có biểu đồ tổng tài sản và cơ cấu theo loại để xem quá trình tích luỹ.

- HTML/CSS/JS thuần, **không cần build**, không cần Node
- 2 chế độ lưu:
  - **Trên máy** (không cần đăng nhập): lưu `localStorage` của trình duyệt
  - **Cloud**: đăng nhập Google → Firestore, dùng chung project `ielts-study-app-tct`
- Chart.js từ CDN
- Deploy thẳng lên GitHub Pages

## Tính năng

- **Ghi nhận đầu tháng**: form điền sẵn lần trước, chỉ cần cập nhật số dư và giá. Sang tháng mới mà chưa ghi → banner nhắc (và dấu ● trên tab trình duyệt).
- **Tách tiết kiệm và biến động giá**: vàng/cổ phiếu có *giá vốn TB* (tự tính lại khi tăng số lượng và nhập tiền thực trả). Mỗi tháng:
  - *Tiết kiệm thêm* = thay đổi của **vốn tự bỏ vào** (ngân hàng + số lượng × giá vốn)
  - *Do giá* = thay đổi của **lãi/lỗ chưa chốt** (giá trị − vốn)
  - Lưu ý: bán vàng/cổ phiếu có lãi rồi chuyển về ngân hàng thì phần lãi đó được tính là "tiết kiệm thêm" ở tháng bán.
- **Mục tiêu**: số tiền + hạn (tháng) → tiến độ, còn thiếu, cần mỗi tháng, dự kiến đạt theo tốc độ tăng TB.

## Dòng tiền

- Chạm ô Thu nhập, Chi tiêu, Tiết kiệm hoặc Tỷ lệ tiết kiệm có dấu ↗ để đến biểu đồ tương ứng theo tháng. Trong Phân tích, năm được chọn sẽ được giữ lại. Chọn **Xem từng lần ghi** để tách các bản ghi cùng tháng theo ngày. Chạm một cột hoặc điểm để xem đúng bản ghi đó.

- Khi chỉ có số dư cũ, tab hiển thị thay đổi vốn giữa các mốc và biểu đồ vàng nếu có. Thay đổi vốn tính từ số dư và giá vốn đầu tư, không phải thu nhập. Chạm cột hoặc mở chi tiết từng kỳ để bổ sung thu nhập cho đúng tháng. Khi có dòng tiền, biểu đồ vàng tiếp tục có trong Phân tích.

- Chọn 3T, 6T, 1N để xem 3, 6 hoặc 12 tháng tính đến mốc mới nhất. Nhấn năm để xem từ tháng 1 đến tháng 12. Tháng thiếu dữ liệu được giữ trống. Số 0 là một giá trị đã ghi.
- Chạm tên đường trên biểu đồ so sánh để bật/tắt thu nhập, chi tiêu hoặc tiết kiệm. Chạm vào điểm hoặc cột để xem số tiền, mức thay đổi và ghi chú. Đường nét đứt thể hiện trung bình các tháng có dữ liệu.
- Tiết kiệm có ba cách xem. Lũy kế cộng các tháng đã biết trong kỳ đang chọn. Tỷ lệ bỏ trống khi thu nhập bằng 0. Biểu đồ vốn và giá trị vàng nằm trong Phân tích, theo năm.
- Kiểm tra các chuỗi dữ liệu bằng `node --experimental-default-type=module tests/flow-charts.mjs`.

- Lần đầu ghi số dư làm mốc. Từ lần sau, nhập các khoản thu kể từ mốc gần nhất, cập nhật số dư và số lượng tài sản. Nhập 0 nếu không có thu nhập. Để trống khi chưa biết.
- Nếu chốt sổ vào đầu tháng sau, chọn lại **Tháng tính dòng tiền**. Mỗi lần ghi chỉ thuộc một tháng. Nhiều lần ghi trong cùng tháng được cộng lại. Để tránh thiếu số liệu, nhập thu nhập cho từng lần ghi. Dữ liệu cũ chưa có dòng tiền chỉ dùng làm mốc số dư.
- Khi mua thêm vàng hoặc cổ phiếu, nhập tổng tiền thực trả. Nếu chỉ có giá vốn bình quân, tiền mua được ước tính từ chênh lệch tổng giá vốn và có thể lệch do làm tròn. Nếu thiếu cả hai thì để trống chi tiêu và tiết kiệm. Thay đổi giá thị trường không tác động đến chi tiêu. Giữ tên loại vàng và mã cổ phiếu nhất quán giữa các lần ghi, mỗi loại một dòng. Hệ thống chỉ tính phần tăng số lượng giữa hai lần ghi. Nếu tiền bán được đưa vào số dư, kết quả chi tiêu có thể thấp hơn thực tế.
- Tiết kiệm = thay đổi số dư ngân hàng + tiền mua tài sản. Chi tiêu = thu nhập − tiết kiệm. Mỗi ghi chú chi ngoài kế hoạch có ngày, lý do và số tiền. Tổng ngoài kế hoạch được hiển thị theo tháng và không trừ thêm vào số dư. Mở chi tiết tháng để sửa hoặc thêm ghi chú vào lần ghi đã lưu.
- Kiểm tra phép tính bằng `node --experimental-default-type=module tests/flow.mjs`.

## Phân tích

- Chọn năm theo tháng dòng tiền, mặc định theo ngày ghi nhận. Tổng kết ghi rõ số tháng có dữ liệu và mốc đầu, cuối kỳ. Nếu không có mốc trước năm đó, lần ghi đầu tiên làm số dư đầu kỳ. Thay đổi lãi/lỗ là chênh lệch lãi/lỗ chưa chốt giữa hai mốc.
- Dự báo lấy mức tăng tổng tài sản trung bình từ lần ghi đầu tiên đến cuối kỳ đã chọn, bao gồm biến động giá. Không cần nhập thu nhập. Có thể nhập mức khác để thử các mốc 300 triệu, 500 triệu, 1 tỷ, 2 tỷ và mục tiêu cá nhân. Thời gian được làm tròn lên theo tháng, giả định mức tăng duy trì đều.
- Chi thường xuyên bằng tổng chi trừ các khoản ngoài kế hoạch đã ghi chú. Trung bình ngày chia cho số ngày của tháng. Chọn tháng để xem chi tiết.
- Vàng dùng giá ghi nhận cuối kỳ. Giá thử áp dụng cho toàn bộ số chỉ và không ghi vào lịch sử. Nếu thiếu giá vốn, ứng dụng dùng giá tại lần ghi như trên Tổng quan.
- Chạy kiểm thử bằng `node --experimental-default-type=module tests/analysis.mjs`.

## Lịch sử mua vàng và bản nháp

- Trong Phân tích, chọn năm để xem lượng vàng đang giữ từng ngày ghi nhận và các lần mua thêm. Ngày hiển thị là ngày ghi nhận. Lần đầu làm mốc số dư. Tăng ròng được tính riêng theo tên từng loại vàng, nên không tách được các giao dịch mua và bán giữa hai mốc.
- Mỗi trình duyệt lưu một bản nháp Ghi nhận cho mỗi tài khoản và một bản riêng cho khách. Bản nháp không đồng bộ lên Cloud, không nằm trong file xuất. Lưu thành công hoặc xác nhận Làm lại sẽ bỏ nháp.
- Trong lúc nhập, Hoàn tác khôi phục lần lượt các dòng vừa xóa trước khi tải lại trang. Đối chiếu số dư theo tên tài khoản. Cảnh báo nếu số tiền từ 1 tỷ đồng hoặc tăng ít nhất 5 lần với mức chênh từ 1 triệu. Cảnh báo không chặn lưu. Ứng dụng hỏi trước khi ghi đè hoặc chuyển ngày của bản ghi cũ.
- Kiểm thử bằng `node --experimental-default-type=module tests/entry.mjs`.

## Giao diện

- Bấm biểu tượng mắt để làm mờ số tiền trên các tab. Lựa chọn được lưu trên trình duyệt. Đây là chế độ che màn hình, dữ liệu lưu và file xuất vẫn giữ nguyên.
- Chọn một phần vòng tròn hoặc tên nhóm để xem từng tài sản. Nút mở rộng trên biểu đồ cho phép xem toàn màn hình. Nhấn Đóng hoặc Esc để trở lại.
- Bản đồ chi tiêu dùng mức trung bình của các tháng có số liệu không âm trong năm đang chọn. Xanh dưới 85%, vàng từ 85% đến 115%, đỏ trên 115%, xám thiếu dữ liệu. Chọn tháng để đọc ghi chú.
- Trong Ghi nhận, chạm tiêu đề nhóm để thu gọn. Số tiền lớn có dòng đọc bằng chữ và thanh lưu hiển thị chênh lệch so với mốc gần nhất trước tháng đó.
- Kiểm thử các hàm hiển thị bằng `node --experimental-default-type=module tests/dashboard.mjs`.

## Cấu trúc

```
index.html              # Giao diện (5 tab: Tổng quan / Ghi nhận / Dòng tiền / Phân tích / Lịch sử)
css/style.css           # Style, tự đổi sáng/tối
js/firebase-config.js   # Thông tin kết nối Firebase
js/db.js                # Auth + đọc/ghi Firestore
js/app.js               # Logic, form, chart
js/dashboard.js         # Đọc số tiền, biểu đồ thu nhỏ và phân nhóm chi tiêu
css/dashboard.css       # Bố cục điện thoại, máy tính và chế độ ẩn số tiền
js/analysis.js          # Tổng tài sản, báo cáo năm, mốc tài sản và vàng
js/flow.js              # Dòng tiền theo kỳ và theo tháng
js/flow-charts.js       # Trục tháng, chuỗi tiết kiệm và nhãn biểu đồ
firestore.rules         # Rules (giống app IELTS, không cần sửa)
```

## Chế độ trên máy → Cloud

- Màn hình đầu chọn **Dùng không cần đăng nhập** → màn hình trống cho **Nhập file JSON** (file xuất từ Lịch sử → Xuất JSON) hoặc **Xem dữ liệu mẫu** để xem biểu đồ; vẫn tự ghi nhận được. Dữ liệu lưu ở `localStorage` key `sr-snapshots` (chỉ trình duyệt đó, xoá dữ liệu trình duyệt là mất). Chế độ này không tải Firebase.
- Khi muốn lưu cloud, bấm **Đăng nhập** → nếu trên máy có dữ liệu, app hỏi có đẩy lên tài khoản không (ngày trùng ghi đè bản trên cloud). Đẩy xong thì xoá bản trên máy.
- Từ chối đẩy thì dữ liệu vẫn nằm trên máy, bấm Đăng xuất → Dùng không cần đăng nhập là thấy lại.

## Cách lưu dữ liệu (cloud)

Mỗi lần ghi nhận là **1 document**, id là ngày, nằm dưới user đang đăng nhập:

```
users/{uid}/savingSnapshots/{YYYY-MM-DD}
{
  date:   "2026-09-29",
  note:   "nhận lương",
  cash:   [{ name: "VCB", amount: 50000000 }],             // ngân hàng
  gold:   [{ name: "SJC", chi: 5, price: 12400000, cost: 9800000 }],  // giá / vốn TB cho 1 chỉ
  stocks: [{ symbol: "FPT", qty: 100, price: 145000, cost: 117500 }],
  totals: { cash, gold, stocks, total, capital, gain, ... },  // tính sẵn cho tiện đọc
  updatedAt: <serverTimestamp>
}
```

Mục tiêu lưu ở `users/{uid}/savingSettings/main` → `{ goal: { amount, deadline: "2027-12" } }` (chế độ trên máy: localStorage `sr-settings`).

Collection `savingSnapshots` nằm cạnh các collection của app IELTS (`vocabulary`, `notes`…) nên không đụng nhau. Rule `users/{userId}/{document=**}` có sẵn đã cho phép, **không cần deploy lại rules**.

Form ghi nhận tự điền sẵn dữ liệu lần gần nhất → mỗi lần chỉ cần sửa số dư và giá.

## Lấy lại thông tin kết nối Firebase

Config đã được điền sẵn trong `js/firebase-config.js`. Nếu cần lấy lại:

1. Vào https://console.firebase.google.com → chọn project **ielts-study-app-tct**
2. ⚙️ **Project settings** → tab **General** → mục **Your apps**
3. Chọn web app có sẵn (hoặc **Add app → Web** để tạo app riêng tên `saving-record`)
4. Mục **SDK setup and configuration** → chọn **Config** → copy object `firebaseConfig`

> Secrets trên GitHub (`VITE_FIREBASE_*` của repo IELTS) **không xem lại được** giá trị — phải lấy từ console như trên.
>
> Config web của Firebase là **public** (nằm trong JS của mọi web app), nên commit vào repo là bình thường. Dữ liệu được bảo vệ bởi Firestore Rules + Authorized domains.

## Chạy local

```bash
python3 -m http.server 5500
# mở http://localhost:5500
```

`localhost` có sẵn trong Authorized domains nên đăng nhập Google chạy được.

## Setup trên GitHub + deploy GitHub Pages

App là web tĩnh (đường dẫn tương đối, có sẵn `.nojekyll`) nên GitHub Pages phục vụ thẳng từ branch `main`, **không cần GitHub Actions, không cần secrets**.

### 1. Tạo repo trên GitHub

1. Vào https://github.com/new
2. **Repository name**: `saving-record`
3. **Visibility**:
   - *Public*: dùng GitHub Pages miễn phí. Code (kể cả Firebase config) công khai — vẫn an toàn vì dữ liệu được Firestore Rules bảo vệ, chỉ chủ tài khoản đọc/ghi được.
   - *Private*: cần GitHub Pro/Team mới bật được Pages.
4. **Không** tick *Add a README / .gitignore / license* (repo local đã có sẵn) → **Create repository**

### 2. Push code

```bash
cd saving-record
git remote add origin https://github.com/TranChucThien/saving-record.git
git push -u origin main
```

> Nếu bị hỏi mật khẩu: GitHub không nhận mật khẩu tài khoản — dùng Personal Access Token (Settings → Developer settings → Tokens) hoặc `gh auth login`, hoặc đổi remote sang SSH `git@github.com:TranChucThien/saving-record.git`.

### 3. Bật GitHub Pages

1. Repo → **Settings** → **Pages** (menu trái)
2. **Build and deployment → Source**: `Deploy from a branch`
3. **Branch**: `main`, folder `/ (root)` → **Save**
4. Đợi 1–2 phút (xem tiến trình ở tab **Actions** → job *pages build and deployment*)
5. Mở: **https://tranchucthien.github.io/saving-record/**

### 4. Kiểm tra Firebase (một lần)

Firebase console → project **ielts-study-app-tct**:

- **Authentication → Settings → Authorized domains**: phải có `tranchucthien.github.io` (app IELTS đã thêm thì có sẵn). Thiếu → **Add domain**.
- **Authentication → Sign-in method**: *Google* đang **Enabled**.
- **Firestore → Rules**: có rule `match /users/{userId}/{document=**}` như file [`firestore.rules`](firestore.rules). Không cần sửa.

### 5. Cập nhật sau này

Sửa code → commit → push, GitHub Pages tự deploy lại sau ~1 phút:

```bash
git add -A && git commit -m "..." && git push
```

Không thấy thay đổi → tải lại cứng (`Ctrl+Shift+R`) vì trình duyệt cache JS/CSS.

### Lỗi thường gặp

| Lỗi | Nguyên nhân / cách sửa |
|---|---|
| Trang 404 | Pages chưa deploy xong, hoặc chọn sai branch/folder ở bước 3 |
| `auth/unauthorized-domain` | Thêm `tranchucthien.github.io` vào Authorized domains |
| `auth/popup-blocked` | Cho phép popup cho trang, rồi bấm đăng nhập lại |
| `permission-denied` khi lưu | Firestore Rules bị đổi — publish lại nội dung `firestore.rules` |
| Kẹt vòng loading | Mạng chặn Firebase/CDN — sau 5 giây app chuyển về màn hình đăng nhập, vẫn dùng được chế độ trên máy |
