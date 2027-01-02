// Chạy trước khi trang vẽ lần đầu để mở lên là đúng màu, không chớp trắng. Phần còn lại ở src/ui/lib/theme.ts.
{
  const saved = localStorage.getItem('tinysub_theme');
  const system = matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  document.documentElement.dataset.theme = saved === 'light' || saved === 'dark' ? saved : system;
}
