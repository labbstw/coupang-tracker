"""Search keywords used to discover products that no promo list has shown yet.

Weighted towards items that usually cost NT$200 or more, since cheaper ones are filtered out.
"""
KEYWORDS = [
    # electronics
    "iphone", "ipad", "macbook", "airpods", "apple watch", "三星手機", "藍牙耳機", "藍牙喇叭",
    "行動電源", "快充充電器", "筆記型電腦", "電競滑鼠", "機械鍵盤", "電腦螢幕", "固態硬碟", "隨身碟",
    "記憶卡", "網通路由器", "智慧手錶", "平板保護殼", "switch 遊戲", "ps5 遊戲", "空拍機", "運動相機",
    # home appliances
    "吸塵器", "掃地機器人", "空氣清淨機", "除濕機", "電風扇", "循環扇", "電暖器", "氣炸鍋",
    "電子鍋", "微波爐", "烤箱", "咖啡機", "果汁機", "快煮壺", "電熨斗", "洗碗機",
    "吹風機", "電動牙刷", "刮鬍刀", "沖牙機", "按摩槍", "按摩椅", "體脂計", "血壓計",
    # kitchen and home
    "不沾鍋", "平底鍋", "保溫瓶", "保溫杯", "便當盒", "刀具組", "收納箱", "衣架",
    "枕頭", "棉被", "床包", "床墊", "涼被", "毛巾", "地毯", "窗簾",
    "檯燈", "工具組", "電鑽", "露營椅", "帳篷", "行李箱", "後背包", "雨傘",
    # health and food
    "魚油", "益生菌", "葉黃素", "維他命", "膠原蛋白", "乳清蛋白", "奶粉", "咖啡豆",
    "濾掛咖啡", "堅果", "橄欖油", "牛肉", "雞胸肉", "保久乳", "燕麥", "蜂蜜",
    # beauty and care
    "面膜", "精華液", "乳液", "防曬乳", "洗面乳", "香水", "洗髮精", "護髮素",
    "沐浴乳", "牙膏", "衛生棉", "染髮劑",
    # baby and pets
    "尿布", "嬰兒推車", "兒童汽座", "奶瓶", "樂高", "玩具", "狗飼料", "貓飼料",
    "貓砂", "寵物罐頭",
    # household
    "洗衣精", "洗衣球", "衛生紙", "廚房紙巾", "濕紙巾", "洗碗精", "風倍清", "垃圾袋",
    # apparel and sports
    "運動鞋", "慢跑鞋", "機能衣", "羽絨外套", "牛仔褲", "瑜珈墊", "啞鈴", "跑步機", "腳踏車",
]


def rotation(day: int, count: int, keywords: list[str] = KEYWORDS) -> list[str]:
    """The `count` keywords for a day number, walking through the list so all of them get a turn."""
    if not keywords or count <= 0:
        return []
    start = (day * count) % len(keywords)
    return [keywords[(start + i) % len(keywords)] for i in range(min(count, len(keywords)))]
