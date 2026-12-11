# База Collectiv Gallery

PostgreSQL: localhost:5434, база art_gallery, пользователь gallery. Параметры подключения в .env.

Текущие 12 таблиц: categories, manufacturers, products, product_properties, product_images, users, feedback, http_sessions, ticket_carts, orders, order_items, user_actions.

products — билеты, categories — их категории, manufacturers — организатор Collectiv Gallery. Произведения и артисты находятся в статических HTML/JSON в public. Таблиц artworks, artwork_properties, artwork_images, artists больше нет. Названия, цены и другие снимки данных в старых заказах сохранены.

Миграции 001–010 уже применены. Не запускайте их повторно. На новой пустой Docker-базе они выполняются автоматически по порядку. 009 убирает прежние cart_items/ticket_types/user_sessions; 010 удаляет таблицы экспонатов после экспорта и оставляет только используемые категории и организатора. Старые SQL сохранены для правильной последовательности миграций.

npm run seed теперь проверяет статический каталог и наличие изображений без записи в базу. Все 22 произведения и 26 артистов сохранены в public.

Резервная копия: backups/2026-11-11-before-static-gallery.dump.
