/**
 * Ngân hàng câu hỏi "Đố vui nhanh" (dùng chung web, app, phòng chơi nhiều người).
 * Mỗi chuỗi viết "Tiếng Việt|English" (không có "|" thì giống nhau). Đáp án đúng luôn là o[0]
 * – khi ra đề sẽ xáo trộn thứ tự đáp án.
 * Bản gốc: web/src/lib/quizBank.ts – chép y nguyên sang mobile/src/quizBank.ts và backend/src/data/quizBank.ts.
 */
export type QuizTopic = 'general' | 'science' | 'geo' | 'history' | 'english' | 'tech' | 'math' | 'study';

export const QUIZ_TOPICS: { id: QuizTopic; label: string }[] = [
  { id: 'general', label: 'Kiến thức chung|General' },
  { id: 'science', label: 'Khoa học|Science' },
  { id: 'geo', label: 'Địa lý|Geography' },
  { id: 'history', label: 'Lịch sử|History' },
  { id: 'english', label: 'Tiếng Anh|English' },
  { id: 'tech', label: 'Công nghệ|Technology' },
  { id: 'math', label: 'Toán|Math' },
  { id: 'study', label: 'Kỹ năng học|Study skills' },
];

export const QUIZ_BANK: { t: QuizTopic; q: string; o: [string, string, string, string] }[] = [
  { t: 'general', q: 'Một tuần có bao nhiêu ngày?|How many days are in a week?', o: ['7', '5', '6', '8'] },
  { t: 'general', q: 'Một giờ có bao nhiêu phút?|How many minutes are in an hour?', o: ['60', '30', '90', '100'] },
  { t: 'general', q: 'Năm nhuận có bao nhiêu ngày?|How many days are in a leap year?', o: ['366', '365', '364', '360'] },
  { t: 'general', q: 'Cầu vồng có bao nhiêu màu?|How many colours are in a rainbow?', o: ['7', '5', '6', '9'] },
  { t: 'general', q: 'Con vật nào được gọi là “chúa sơn lâm”?|Which animal is called the “king of the jungle”?', o: ['Sư tử|Lion', 'Voi|Elephant', 'Gấu|Bear', 'Đại bàng|Eagle'] },
  { t: 'general', q: 'Bàn cờ vua có bao nhiêu ô?|How many squares are on a chessboard?', o: ['64', '49', '81', '100'] },
  { t: 'general', q: 'Loài động vật trên cạn lớn nhất là gì?|What is the largest land animal?', o: ['Voi châu Phi|African elephant', 'Hà mã|Hippo', 'Tê giác|Rhino', 'Hươu cao cổ|Giraffe'] },
  { t: 'general', q: 'Một thế kỷ là bao nhiêu năm?|How many years are in a century?', o: ['100', '10', '50', '1000'] },
  { t: 'general', q: 'Nhạc cụ nào có phím đen và trắng?|Which instrument has black and white keys?', o: ['Đàn piano|Piano', 'Đàn guitar|Guitar', 'Sáo|Flute', 'Trống|Drum'] },
  { t: 'general', q: 'Trộn xanh dương với vàng được màu gì?|Mixing blue and yellow makes which colour?', o: ['Xanh lá|Green', 'Tím|Purple', 'Cam|Orange', 'Nâu|Brown'] },
  { t: 'science', q: 'Nước đóng băng ở bao nhiêu độ C?|At what °C does water freeze?', o: ['0°C', '10°C', '32°C', '100°C'] },
  { t: 'science', q: 'Nước sôi ở bao nhiêu độ C (áp suất thường)?|At what °C does water boil (sea level)?', o: ['100°C', '90°C', '80°C', '120°C'] },
  { t: 'science', q: 'Hành tinh nào gần Mặt Trời nhất?|Which planet is closest to the Sun?', o: ['Sao Thủy|Mercury', 'Sao Kim|Venus', 'Trái Đất|Earth', 'Sao Hỏa|Mars'] },
  { t: 'science', q: 'Hành tinh lớn nhất Hệ Mặt Trời là gì?|What is the largest planet in the Solar System?', o: ['Sao Mộc|Jupiter', 'Sao Thổ|Saturn', 'Trái Đất|Earth', 'Sao Hải Vương|Neptune'] },
  { t: 'science', q: 'Ký hiệu hóa học của oxy là gì?|What is the chemical symbol for oxygen?', o: ['O', 'Ox', 'Oy', 'C'] },
  { t: 'science', q: 'Ký hiệu hóa học của vàng là gì?|What is the chemical symbol for gold?', o: ['Au', 'Ag', 'Go', 'Gd'] },
  { t: 'science', q: 'Công thức hóa học của nước là gì?|What is the chemical formula of water?', o: ['H₂O', 'CO₂', 'O₂', 'NaCl'] },
  { t: 'science', q: 'Cây dùng ánh sáng tạo thức ăn qua quá trình nào?|Plants make food from light through which process?', o: ['Quang hợp|Photosynthesis', 'Hô hấp|Respiration', 'Bay hơi|Evaporation', 'Lên men|Fermentation'] },
  { t: 'science', q: 'Khí nào chiếm nhiều nhất trong không khí?|Which gas makes up most of the air?', o: ['Nitơ|Nitrogen', 'Oxy|Oxygen', 'CO₂|Carbon dioxide', 'Hydro|Hydrogen'] },
  { t: 'science', q: 'Cơ quan nào bơm máu đi khắp cơ thể?|Which organ pumps blood around the body?', o: ['Tim|Heart', 'Phổi|Lungs', 'Gan|Liver', 'Thận|Kidneys'] },
  { t: 'science', q: 'Người trưởng thành có khoảng bao nhiêu chiếc xương?|About how many bones does an adult have?', o: ['206', '106', '306', '156'] },
  { t: 'science', q: 'Đơn vị đo lực trong hệ SI là gì?|What is the SI unit of force?', o: ['Newton', 'Joule', 'Watt', 'Pascal'] },
  { t: 'science', q: 'Ánh sáng đi nhanh nhất trong môi trường nào?|Light travels fastest in…', o: ['Chân không|A vacuum', 'Nước|Water', 'Thủy tinh|Glass', 'Không khí ẩm|Humid air'] },
  { t: 'science', q: 'Trái Đất quay quanh Mặt Trời một vòng mất bao lâu?|How long does Earth take to orbit the Sun?', o: ['1 năm|1 year', '1 ngày|1 day', '1 tháng|1 month', '10 năm|10 years'] },
  { t: 'geo', q: 'Thủ đô của Việt Nam là gì?|What is the capital of Vietnam?', o: ['Hà Nội|Hanoi', 'TP. Hồ Chí Minh|Ho Chi Minh City', 'Đà Nẵng|Da Nang', 'Huế|Hue'] },
  { t: 'geo', q: 'Thủ đô của Nhật Bản là gì?|What is the capital of Japan?', o: ['Tokyo', 'Osaka', 'Kyoto', 'Seoul'] },
  { t: 'geo', q: 'Thủ đô của Pháp là gì?|What is the capital of France?', o: ['Paris', 'Lyon', 'London', 'Rome'] },
  { t: 'geo', q: 'Thủ đô của Úc là gì?|What is the capital of Australia?', o: ['Canberra', 'Sydney', 'Melbourne', 'Perth'] },
  { t: 'geo', q: 'Đại dương lớn nhất thế giới là gì?|What is the largest ocean?', o: ['Thái Bình Dương|Pacific', 'Đại Tây Dương|Atlantic', 'Ấn Độ Dương|Indian', 'Bắc Băng Dương|Arctic'] },
  { t: 'geo', q: 'Ngọn núi cao nhất thế giới là gì?|What is the highest mountain in the world?', o: ['Everest', 'K2', 'Phan Xi Păng|Fansipan', 'Kilimanjaro'] },
  { t: 'geo', q: 'Đỉnh núi cao nhất Việt Nam là gì?|What is the highest peak in Vietnam?', o: ['Phan Xi Păng|Fansipan', 'Bà Đen|Ba Den', 'Ngọc Linh|Ngoc Linh', 'Lang Biang'] },
  { t: 'geo', q: 'Châu lục nào lớn nhất?|Which is the largest continent?', o: ['Châu Á|Asia', 'Châu Phi|Africa', 'Châu Âu|Europe', 'Châu Mỹ|America'] },
  { t: 'geo', q: 'Sông nào chảy qua Hà Nội?|Which river flows through Hanoi?', o: ['Sông Hồng|Red River', 'Sông Mê Kông|Mekong', 'Sông Hương|Perfume River', 'Sông Đà|Da River'] },
  { t: 'geo', q: 'Sa mạc nóng lớn nhất thế giới là gì?|What is the largest hot desert?', o: ['Sahara', 'Gobi', 'Kalahari', 'Atacama'] },
  { t: 'geo', q: 'Vịnh Hạ Long thuộc tỉnh nào?|Ha Long Bay is in which province?', o: ['Quảng Ninh|Quang Ninh', 'Hải Phòng|Hai Phong', 'Khánh Hòa|Khanh Hoa', 'Thanh Hóa|Thanh Hoa'] },
  { t: 'geo', q: 'Quốc gia nào đông dân nhất thế giới (2024)?|Which country had the largest population in 2024?', o: ['Ấn Độ|India', 'Trung Quốc|China', 'Mỹ|USA', 'Indonesia'] },
  { t: 'history', q: 'Ai đọc Tuyên ngôn Độc lập năm 1945?|Who read Vietnam’s Declaration of Independence in 1945?', o: ['Hồ Chí Minh|Ho Chi Minh', 'Võ Nguyên Giáp|Vo Nguyen Giap', 'Phạm Văn Đồng|Pham Van Dong', 'Trường Chinh|Truong Chinh'] },
  { t: 'history', q: 'Trận Bạch Đằng năm 938 do ai chỉ huy?|Who led the Battle of Bach Dang in 938?', o: ['Ngô Quyền|Ngo Quyen', 'Trần Hưng Đạo|Tran Hung Dao', 'Lý Thường Kiệt|Ly Thuong Kiet', 'Lê Lợi|Le Loi'] },
  { t: 'history', q: 'Chiến thắng Điện Biên Phủ diễn ra năm nào?|In which year was the Dien Bien Phu victory?', o: ['1954', '1945', '1975', '1968'] },
  { t: 'history', q: 'Ai là người đầu tiên đặt chân lên Mặt Trăng?|Who was the first person to walk on the Moon?', o: ['Neil Armstrong', 'Yuri Gagarin', 'Buzz Aldrin', 'Michael Collins'] },
  { t: 'history', q: 'Kim tự tháp Giza nằm ở nước nào?|In which country are the Pyramids of Giza?', o: ['Ai Cập|Egypt', 'Mexico', 'Peru', 'Hy Lạp|Greece'] },
  { t: 'history', q: 'Ai đưa bóng đèn sợi đốt vào sử dụng rộng rãi?|Who commercialised the incandescent light bulb?', o: ['Thomas Edison', 'Isaac Newton', 'Albert Einstein', 'Galileo Galilei'] },
  { t: 'history', q: 'Ai đề ra thuyết tương đối?|Who developed the theory of relativity?', o: ['Albert Einstein', 'Isaac Newton', 'Marie Curie', 'Nikola Tesla'] },
  { t: 'history', q: 'Văn Miếu – Quốc Tử Giám ở thành phố nào?|In which city is the Temple of Literature?', o: ['Hà Nội|Hanoi', 'Huế|Hue', 'Hội An|Hoi An', 'Đà Lạt|Da Lat'] },
  { t: 'english', q: 'Từ trái nghĩa với “ancient” là gì?|What is the opposite of “ancient”?', o: ['Modern', 'Quiet', 'Heavy', 'Narrow'] },
  { t: 'english', q: 'Điền từ: “She ___ to school every day.”|Fill in: “She ___ to school every day.”', o: ['goes', 'go', 'going', 'gone'] },
  { t: 'english', q: '“Reliable” nghĩa là gì?|What does “reliable” mean?', o: ['Đáng tin cậy|Trustworthy', 'Ồn ào|Noisy', 'Xa xôi|Distant', 'Đắt đỏ|Expensive'] },
  { t: 'english', q: 'Quá khứ của “go” là gì?|What is the past tense of “go”?', o: ['went', 'goed', 'gone', 'going'] },
  { t: 'english', q: 'Số nhiều của “child” là gì?|What is the plural of “child”?', o: ['children', 'childs', 'childes', 'childer'] },
  { t: 'english', q: 'Điền từ: “I have lived here ___ 2020.”|Fill in: “I have lived here ___ 2020.”', o: ['since', 'for', 'from', 'at'] },
  { t: 'english', q: 'Từ đồng nghĩa với “happy” là gì?|What is a synonym of “happy”?', o: ['Joyful', 'Angry', 'Tired', 'Afraid'] },
  { t: 'english', q: '“Library” nghĩa là gì?|A “library” is a place to…', o: ['Thư viện|Borrow books', 'Hiệu sách|Buy books', 'Phòng thí nghiệm|Do experiments', 'Bệnh viện|See a doctor'] },
  { t: 'english', q: 'Câu nào đúng ngữ pháp?|Which sentence is correct?', o: ['He doesn’t like coffee.', 'He don’t like coffee.', 'He not like coffee.', 'He doesn’t likes coffee.'] },
  { t: 'english', q: 'So sánh hơn của “good” là gì?|What is the comparative of “good”?', o: ['better', 'gooder', 'best', 'more good'] },
  { t: 'english', q: '“Procrastinate” nghĩa là gì?|What does “procrastinate” mean?', o: ['Trì hoãn|To put things off', 'Tập trung|To focus', 'Tóm tắt|To summarise', 'Dự đoán|To predict'] },
  { t: 'english', q: 'Điền từ: “If I ___ you, I would study harder.”|Fill in: “If I ___ you, I would study harder.”', o: ['were', 'am', 'be', 'been'] },
  { t: 'tech', q: 'HTML dùng chủ yếu để làm gì?|What is HTML mainly used for?', o: ['Tạo cấu trúc trang web|Structuring web pages', 'Nén ảnh|Compressing images', 'Quản lý cơ sở dữ liệu|Managing databases', 'Mã hóa video|Encoding video'] },
  { t: 'tech', q: 'CSS dùng để làm gì?|What is CSS used for?', o: ['Tạo kiểu giao diện|Styling pages', 'Gửi email|Sending email', 'Chạy máy chủ|Running servers', 'Lưu mật khẩu|Storing passwords'] },
  { t: 'tech', q: 'CPU là gì?|What is a CPU?', o: ['Bộ xử lý trung tâm|Central processing unit', 'Bộ nhớ ngoài|External storage', 'Card màn hình|Graphics card', 'Bộ nguồn|Power supply'] },
  { t: 'tech', q: 'HTTPS thêm điều gì so với HTTP?|What does HTTPS add over HTTP?', o: ['Mã hóa kết nối|Encryption', 'Độ phân giải cao|Higher resolution', 'Chạy ngoại tuyến|Offline mode', 'Tự dịch trang|Auto translation'] },
  { t: 'tech', q: '1 byte bằng bao nhiêu bit?|How many bits are in a byte?', o: ['8', '4', '16', '10'] },
  { t: 'tech', q: 'RAM mất dữ liệu khi nào?|When does RAM lose its data?', o: ['Khi tắt máy|When the power is off', 'Khi đầy|When it is full', 'Mỗi giờ|Every hour', 'Không bao giờ|Never'] },
  { t: 'tech', q: 'Mật khẩu nào an toàn nhất?|Which password is the strongest?', o: ['T#8kq!Lz2v', '123456', 'password', 'ngaysinh2005'] },
  { t: 'tech', q: 'Phím tắt sao chép trên Windows là gì?|What is the Windows shortcut to copy?', o: ['Ctrl + C', 'Ctrl + V', 'Ctrl + X', 'Ctrl + Z'] },
  { t: 'tech', q: 'Ngôn ngữ nào chạy trực tiếp trong trình duyệt?|Which language runs natively in web browsers?', o: ['JavaScript', 'Python', 'C++', 'Java'] },
  { t: 'tech', q: '“Phishing” là gì?|What is “phishing”?', o: ['Lừa lấy thông tin cá nhân|Tricking people into giving data', 'Sao lưu dữ liệu|Backing up data', 'Tăng tốc mạng|Speeding up Wi-Fi', 'Diệt virus|Removing viruses'] },
  { t: 'tech', q: 'Đơn vị nào lớn nhất?|Which unit is the largest?', o: ['Terabyte', 'Gigabyte', 'Megabyte', 'Kilobyte'] },
  { t: 'math', q: '7 × 8 = ?', o: ['56', '54', '64', '48'] },
  { t: 'math', q: '144 : 12 = ?|144 ÷ 12 = ?', o: ['12', '11', '14', '13'] },
  { t: 'math', q: '√81 = ?', o: ['9', '8', '7', '18'] },
  { t: 'math', q: '15% của 200 là bao nhiêu?|What is 15% of 200?', o: ['30', '15', '20', '35'] },
  { t: 'math', q: 'Tổng các góc trong một tam giác bằng bao nhiêu?|The angles of a triangle add up to…', o: ['180°', '90°', '360°', '270°'] },
  { t: 'math', q: 'Số nguyên tố nhỏ nhất là số nào?|What is the smallest prime number?', o: ['2', '1', '3', '0'] },
  { t: 'math', q: '2⁵ = ?', o: ['32', '10', '25', '64'] },
  { t: 'math', q: 'Số π xấp xỉ bằng bao nhiêu?|π is approximately…', o: ['3,14|3.14', '3,41|3.41', '2,72|2.72', '1,62|1.62'] },
  { t: 'math', q: 'Diện tích hình vuông cạnh 5 cm là bao nhiêu?|What is the area of a square with 5 cm sides?', o: ['25 cm²', '20 cm²', '10 cm²', '30 cm²'] },
  { t: 'math', q: '0,5 bằng phân số nào?|0.5 equals which fraction?', o: ['1/2', '1/5', '5/1', '2/5'] },
  { t: 'math', q: 'Hình nào có 6 mặt là hình vuông bằng nhau?|Which shape has 6 equal square faces?', o: ['Hình lập phương|Cube', 'Hình chóp|Pyramid', 'Hình trụ|Cylinder', 'Hình cầu|Sphere'] },
  { t: 'math', q: 'Giải 3x + 5 = 20, x bằng bao nhiêu?|Solve 3x + 5 = 20. What is x?', o: ['5', '4', '6', '15'] },
  { t: 'study', q: 'Một Pomodoro cổ điển có bao nhiêu phút tập trung?|How many minutes of focus is a classic Pomodoro?', o: ['25', '10', '45', '60'] },
  { t: 'study', q: 'Ôn tập ngắt quãng (spaced repetition) giúp gì?|What does spaced repetition help with?', o: ['Nhớ lâu hơn|Long-term memory', 'Đọc nhanh hơn|Faster reading', 'Ngủ ít hơn|Needing less sleep', 'Gõ phím nhanh hơn|Faster typing'] },
  { t: 'study', q: 'Tự kiểm tra (active recall) là gì?|What is active recall?', o: ['Tự nhớ lại mà không nhìn tài liệu|Retrieving from memory', 'Đọc đi đọc lại|Re-reading', 'Tô đậm sách|Highlighting', 'Chép lại bài|Copying notes'] },
  { t: 'study', q: 'Điều gì làm giảm tập trung nhiều nhất khi học?|What hurts focus the most while studying?', o: ['Thông báo điện thoại|Phone notifications', 'Uống nước|Drinking water', 'Ánh sáng tốt|Good lighting', 'Bàn gọn gàng|A tidy desk'] },
  { t: 'study', q: 'Ngủ đủ giấc giúp gì cho việc học?|How does good sleep help learning?', o: ['Củng cố trí nhớ|It consolidates memory', 'Không ảnh hưởng|It has no effect', 'Làm quên bài|It makes you forget', 'Chỉ giúp thể lực|It only helps the body'] },
  { t: 'study', q: 'Mục tiêu SMART cần có yếu tố nào?|A SMART goal must be…', o: ['Đo lường được|Measurable', 'Thật mơ hồ|Vague', 'Không có hạn chót|Open-ended', 'Bất khả thi|Impossible'] },
  { t: 'study', q: 'Kỹ thuật Feynman là gì?|What is the Feynman technique?', o: ['Giảng lại bằng lời đơn giản|Explaining it in simple words', 'Học thuộc lòng|Rote memorising', 'Thức trắng đêm học|Pulling all-nighters', 'Nghe nhạc khi học|Listening to music'] },
];

export interface QuizQuestion {
  prompt: string;
  options: string[];
  answer: number;
  topic: QuizTopic;
}

/** Lấy phần theo ngôn ngữ của chuỗi "vi|en" */
export const pickLang = (s: string, lang: 'vi' | 'en') => {
  const i = s.indexOf('|');
  return i < 0 ? s : lang === 'en' ? s.slice(i + 1) : s.slice(0, i);
};

/** Ra đề: chọn ngẫu nhiên `count` câu (lọc theo chủ đề nếu có) rồi xáo trộn thứ tự đáp án */
export function makeQuiz(count: number, lang: 'vi' | 'en', topic: QuizTopic | 'all' = 'all', rand: () => number = Math.random): QuizQuestion[] {
  const pool = QUIZ_BANK.filter((x) => topic === 'all' || x.t === topic);
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  return pool.slice(0, Math.min(count, pool.length)).map((x) => {
    const order = [0, 1, 2, 3];
    for (let i = 3; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1));
      [order[i], order[j]] = [order[j], order[i]];
    }
    return { topic: x.t, prompt: pickLang(x.q, lang), options: order.map((k) => pickLang(x.o[k], lang)), answer: order.indexOf(0) };
  });
}
