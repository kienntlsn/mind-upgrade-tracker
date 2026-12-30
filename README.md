# Nâng Cấp Tư Duy — Personal Cognitive & Problem-Solving Tracker

Ứng dụng web tĩnh (PWA) theo dõi quá trình rèn luyện 4 trụ cột tư duy:
1. **Phần cứng sinh học:** Giấc ngủ, vận động Cardio, nước & dinh dưỡng.
2. **Dọn rác & Tập trung sâu:** Không cầm điện thoại 30p sáng, cắt video ngắn, đồng hồ Deep Work.
3. **Ghi nhớ sâu:** Active Recall / Spaced Repetition & ghi chú Kỹ thuật Feynman.
4. **Problem Solving:** Lộ trình 5 cấp độ + nhật ký Case Study & điểm mù logic.

## Kiến trúc bảo mật & tự động lưu (0đ)
- **Kho công khai này (`mind-upgrade-tracker`)** chỉ chứa giao diện tĩnh chạy trên GitHub Pages, không chứa dữ liệu cá nhân.
- **Kho riêng tư (`mind-upgrade-data`)** lưu file `progress.json`. Khi bạn nhập GitHub Fine-grained Personal Access Token (chỉ cấp quyền `Contents: Read and write` cho duy nhất kho `mind-upgrade-data`) một lần trên trình duyệt, ứng dụng sẽ tự động kéo và tự lưu dữ liệu đồng bộ giữa điện thoại và máy tính.
