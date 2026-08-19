import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { SSEServerTransport } from '@modelcontextprotocol/sdk/server/sse.js';
import {
  CallToolRequestSchema,
  ListToolsRequestSchema,
} from '@modelcontextprotocol/sdk/types.js';
import express from 'express';
import { client } from './client.js';
import { login, logout, getProfile } from './auth.js';
import {
  autocomplete,
  searchFood,
  getFoodDetail,
  searchRecipe,
  searchActivity,
} from './tools/search.js';
import { addFood, addRecipe, addActivity, type MealSlot } from './tools/add.js';
import { getDiary, getDiaryCalendar, getDiarySummary, formatDiaryReport } from './tools/diary.js';
import { editFoodEntry, deleteFoodEntry, deleteActivityEntry, moveFoodEntry } from './tools/edit.js';
import { addWater, getWater, addWeight, getWeightHistory, getLastWeight } from './tools/tracking.js';

const server = new Server(
  { name: 'tablycja-mcp', version: '1.0.0' },
  { capabilities: { tools: {} } }
);

server.setRequestHandler(ListToolsRequestSchema, async () => ({
  tools: [
    // --- Auth ---
    {
      name: 'login',
      description: 'Увійти в акаунт tablycjakalorijnosti.com.ua',
      inputSchema: {
        type: 'object',
        properties: {
          email: { type: 'string' },
          password: { type: 'string' },
        },
        required: ['email', 'password'],
      },
    },
    {
      name: 'logout',
      description: 'Вийти з акаунту',
      inputSchema: { type: 'object', properties: {} },
    },
    {
      name: 'get_profile',
      description: 'Профіль користувача: вага, зріст, добова норма ккал і БЖВ',
      inputSchema: { type: 'object', properties: {} },
    },

    // --- Search ---
    {
      name: 'autocomplete',
      description: 'Швидкий пошук продуктів, страв або активностей по назві (автокомпліт)',
      inputSchema: {
        type: 'object',
        properties: {
          query: { type: 'string', description: 'Пошуковий запит' },
          type: {
            type: 'string',
            enum: ['foodstuff-activity-meal', 'foodstuff', 'activity', 'meal'],
            description: 'Тип пошуку (за замовчуванням: foodstuff-activity-meal)',
          },
        },
        required: ['query'],
      },
    },
    {
      name: 'search_food',
      description: 'Розширений пошук продуктів з фільтрами по калоріях, бренду, тегу',
      inputSchema: {
        type: 'object',
        properties: {
          query: { type: 'string', description: 'Назва продукту' },
          min: { type: 'number', description: 'Мінімальна калорійність (ккал/100г)' },
          max: { type: 'number', description: 'Максимальна калорійність (ккал/100г)' },
          brand: { type: 'string', description: 'Фільтр по бренду' },
          tag: { type: 'string', description: 'Фільтр по тегу (вітамін, мінерал тощо)' },
          page: { type: 'number', description: 'Сторінка (за замовчуванням: 1)' },
          limit: { type: 'number', description: 'Кількість результатів (за замовчуванням: 20)' },
        },
      },
    },
    {
      name: 'get_food_detail',
      description: 'Детальна інформація про продукт: КБЖВ для заданої кількості та одиниці виміру',
      inputSchema: {
        type: 'object',
        properties: {
          id: { type: 'string', description: 'ID продукту' },
          multiplier: { type: 'number', description: 'Кількість в грамах (за замовчуванням: 100)' },
          unit: { type: 'string', enum: ['kcal', 'kj'], description: 'Одиниця енергії' },
        },
        required: ['id'],
      },
    },
    {
      name: 'search_recipe',
      description: 'Пошук рецептів за назвою, тегами, часом приготування',
      inputSchema: {
        type: 'object',
        properties: {
          query: { type: 'string', description: 'Назва рецепту' },
          type: {
            type: 'string',
            enum: ['public', 'my', 'favorite'],
            description: 'Тип рецептів (за замовчуванням: public)',
          },
          tags: { type: 'string', description: 'Теги через кому' },
          preparationTime: { type: 'number', description: 'Макс. час приготування (хв)' },
          page: { type: 'number' },
          limit: { type: 'number' },
        },
      },
    },
    {
      name: 'search_activity',
      description: 'Пошук фізичних активностей для запису витрат калорій',
      inputSchema: {
        type: 'object',
        properties: {
          query: { type: 'string', description: 'Назва активності' },
          page: { type: 'number' },
          limit: { type: 'number' },
        },
        required: ['query'],
      },
    },

    // --- Diary ---
    {
      name: 'get_diary',
      description: 'Отримати всі записи щоденника харчування за дату',
      inputSchema: {
        type: 'object',
        properties: {
          date: { type: 'string', description: 'Дата у форматі YYYY-MM-DD або DD.MM.YYYY' },
        },
        required: ['date'],
      },
    },
    {
      name: 'get_diary_summary',
      description: 'Зведення за день: спожито / норма / залишок по ккал і БЖВ. Повертає читабельний звіт.',
      inputSchema: {
        type: 'object',
        properties: {
          date: { type: 'string', description: 'Дата у форматі YYYY-MM-DD або DD.MM.YYYY' },
        },
        required: ['date'],
      },
    },
    {
      name: 'get_diary_calendar',
      description: 'Показати які дні місяця заповнені у щоденнику',
      inputSchema: {
        type: 'object',
        properties: {
          month: { type: 'string', description: 'Місяць у форматі YYYY-MM' },
        },
        required: ['month'],
      },
    },

    // --- Add ---
    {
      name: 'add_food',
      description: 'Додати продукт до щоденника харчування',
      inputSchema: {
        type: 'object',
        properties: {
          foodId: { type: 'string', description: 'ID продукту (з search_food або autocomplete)' },
          date: { type: 'string', description: 'Дата у форматі YYYY-MM-DD або DD.MM.YYYY' },
          mealSlot: {
            type: 'string',
            enum: ['breakfast', 'snack_am', 'lunch', 'snack_pm', 'dinner', 'snack_eve'],
            description: 'Прийом їжі: breakfast/snack_am/lunch/snack_pm/dinner/snack_eve',
          },
          amount: { type: 'number', description: 'Кількість у грамах або мл' },
          unitGuid: { type: 'string', description: 'ID одиниці виміру (необов\'язково)' },
          time: { type: 'string', description: 'Час у форматі HH:MM (необов\'язково)' },
        },
        required: ['foodId', 'date', 'mealSlot', 'amount'],
      },
    },
    {
      name: 'add_recipe',
      description: 'Додати рецепт до щоденника харчування',
      inputSchema: {
        type: 'object',
        properties: {
          recipeId: { type: 'string', description: 'ID рецепту (з search_recipe)' },
          date: { type: 'string', description: 'Дата у форматі YYYY-MM-DD або DD.MM.YYYY' },
          mealSlot: {
            type: 'string',
            enum: ['breakfast', 'snack_am', 'lunch', 'snack_pm', 'dinner', 'snack_eve'],
          },
          multiplier: { type: 'number', description: 'Множник порції (за замовчуванням: 1)' },
          time: { type: 'string', description: 'Час у форматі HH:MM (необов\'язково)' },
        },
        required: ['recipeId', 'date', 'mealSlot'],
      },
    },
    // --- Edit ---
    {
      name: 'edit_food_entry',
      description: 'Редагувати запис продукту у щоденнику: змінити кількість, прийом їжі або дату',
      inputSchema: {
        type: 'object',
        properties: {
          entryId: { type: 'string', description: 'ID запису (з get_diary)' },
          amount: { type: 'number', description: 'Нова кількість у грамах або мл' },
          mealSlot: {
            type: 'string',
            enum: ['breakfast', 'snack_am', 'lunch', 'snack_pm', 'dinner', 'snack_eve'],
            description: 'Новий прийом їжі',
          },
          date: { type: 'string', description: 'Нова дата у форматі YYYY-MM-DD або DD.MM.YYYY' },
          time: { type: 'string', description: 'Новий час HH:MM' },
        },
        required: ['entryId'],
      },
    },
    {
      name: 'move_food_entry',
      description: 'Перемістити запис продукту до іншого прийому їжі (сніданок → обід тощо)',
      inputSchema: {
        type: 'object',
        properties: {
          entryId: { type: 'string', description: 'ID запису (з get_diary)' },
          mealSlot: {
            type: 'string',
            enum: ['breakfast', 'snack_am', 'lunch', 'snack_pm', 'dinner', 'snack_eve'],
          },
        },
        required: ['entryId', 'mealSlot'],
      },
    },
    {
      name: 'delete_food_entry',
      description: 'Видалити запис продукту зі щоденника',
      inputSchema: {
        type: 'object',
        properties: {
          entryId: { type: 'string', description: 'ID запису (з get_diary)' },
        },
        required: ['entryId'],
      },
    },
    {
      name: 'delete_activity_entry',
      description: 'Видалити запис фізичної активності зі щоденника',
      inputSchema: {
        type: 'object',
        properties: {
          entryId: { type: 'string', description: 'ID запису активності (з get_diary)' },
        },
        required: ['entryId'],
      },
    },

    // --- Tracking ---
    {
      name: 'add_water',
      description: 'Записати кількість випитої води за день (мл)',
      inputSchema: {
        type: 'object',
        properties: {
          date: { type: 'string', description: 'Дата у форматі YYYY-MM-DD або DD.MM.YYYY' },
          amount: { type: 'number', description: 'Кількість води в мл' },
        },
        required: ['date', 'amount'],
      },
    },
    {
      name: 'get_water',
      description: 'Отримати дані про споживання води за день',
      inputSchema: {
        type: 'object',
        properties: {
          date: { type: 'string', description: 'Дата у форматі YYYY-MM-DD або DD.MM.YYYY' },
        },
        required: ['date'],
      },
    },
    {
      name: 'add_weight',
      description: 'Записати поточну вагу тіла (кг)',
      inputSchema: {
        type: 'object',
        properties: {
          date: { type: 'string', description: 'Дата у форматі YYYY-MM-DD або DD.MM.YYYY' },
          weight: { type: 'number', description: 'Вага в кілограмах (наприклад: 68.5)' },
        },
        required: ['date', 'weight'],
      },
    },
    {
      name: 'get_weight_history',
      description: 'Отримати історію ваги за вказаний період',
      inputSchema: {
        type: 'object',
        properties: {
          from: { type: 'string', description: 'Початок періоду YYYY-MM-DD (необов\'язково)' },
          to: { type: 'string', description: 'Кінець періоду YYYY-MM-DD (необов\'язково)' },
        },
      },
    },
    {
      name: 'get_last_weight',
      description: 'Отримати останній записаний показник ваги',
      inputSchema: { type: 'object', properties: {} },
    },

    {
      name: 'add_activity',
      description: 'Записати фізичну активність та витрати калорій',
      inputSchema: {
        type: 'object',
        properties: {
          activityId: { type: 'string', description: 'ID активності (з search_activity)' },
          date: { type: 'string', description: 'Дата у форматі YYYY-MM-DD або DD.MM.YYYY' },
          duration: { type: 'number', description: 'Тривалість (хвилини або години)' },
          durationUnit: { type: 'string', enum: ['min', 'hour'], description: 'Одиниця тривалості (за замовчуванням: min)' },
          time: { type: 'string', description: 'Час початку HH:MM (необов\'язково)' },
        },
        required: ['activityId', 'date', 'duration'],
      },
    },
  ],
}));

server.setRequestHandler(CallToolRequestSchema, async (request) => {
  const { name, arguments: args } = request.params;
  const a = args as Record<string, unknown>;

  try {
    switch (name) {
      // --- Auth ---
      case 'login': {
        await login(a.email as string, a.password as string);
        return text('Успішно увійшли в акаунт.');
      }
      case 'logout': {
        await logout();
        return text('Вийшли з акаунту.');
      }
      case 'get_profile': {
        const profile = await getProfile();
        return json(profile);
      }

      // --- Search ---
      case 'autocomplete': {
        const items = await autocomplete(
          a.query as string,
          a.type as 'foodstuff-activity-meal' | 'foodstuff' | 'activity' | 'meal' | undefined
        );
        return json(items);
      }
      case 'search_food': {
        const result = await searchFood({
          query: a.query as string | undefined,
          min: a.min as number | undefined,
          max: a.max as number | undefined,
          brand: a.brand as string | undefined,
          tag: a.tag as string | undefined,
          page: a.page as number | undefined,
          limit: a.limit as number | undefined,
        });
        return json(result);
      }
      case 'get_food_detail': {
        const detail = await getFoodDetail(
          a.id as string,
          a.multiplier as number | undefined,
          a.unit as 'kcal' | 'kj' | undefined
        );
        return json(detail);
      }
      case 'search_recipe': {
        const result = await searchRecipe({
          query: a.query as string | undefined,
          type: a.type as 'public' | 'my' | 'favorite' | undefined,
          tags: a.tags as string | undefined,
          preparationTime: a.preparationTime as number | undefined,
          page: a.page as number | undefined,
          limit: a.limit as number | undefined,
        });
        return json(result);
      }
      case 'search_activity': {
        const result = await searchActivity(
          a.query as string,
          a.page as number | undefined,
          a.limit as number | undefined
        );
        return json(result);
      }

      // --- Diary ---
      case 'get_diary': {
        const diary = await getDiary(a.date as string);
        return json(diary);
      }
      case 'get_diary_summary': {
        const [diary, summary] = await Promise.all([
          getDiary(a.date as string),
          getDiarySummary(a.date as string),
        ]);
        return text(formatDiaryReport(diary, summary));
      }
      case 'get_diary_calendar': {
        const calendar = await getDiaryCalendar(a.month as string);
        return json(calendar);
      }

      // --- Edit ---
      case 'edit_food_entry': {
        const result = await editFoodEntry({
          entryId: a.entryId as string,
          amount: a.amount as number | undefined,
          mealSlot: a.mealSlot as MealSlot | undefined,
          date: a.date as string | undefined,
          time: a.time as string | undefined,
        });
        return json(result);
      }
      case 'move_food_entry': {
        const result = await moveFoodEntry(a.entryId as string, a.mealSlot as MealSlot);
        return json(result);
      }
      case 'delete_food_entry': {
        const result = await deleteFoodEntry(a.entryId as string);
        return text(`Запис ${a.entryId} видалено. ${JSON.stringify(result)}`);
      }
      case 'delete_activity_entry': {
        const result = await deleteActivityEntry(a.entryId as string);
        return text(`Запис активності ${a.entryId} видалено. ${JSON.stringify(result)}`);
      }

      // --- Tracking ---
      case 'add_water': {
        const result = await addWater(a.date as string, a.amount as number);
        return json(result);
      }
      case 'get_water': {
        const result = await getWater(a.date as string);
        return json(result);
      }
      case 'add_weight': {
        const result = await addWeight(a.date as string, a.weight as number);
        return json(result);
      }
      case 'get_weight_history': {
        const result = await getWeightHistory({
          from: a.from as string | undefined,
          to: a.to as string | undefined,
        });
        return json(result);
      }
      case 'get_last_weight': {
        const result = await getLastWeight();
        return json(result);
      }

      // --- Add ---
      case 'add_food': {
        const result = await addFood({
          foodId: a.foodId as string,
          date: a.date as string,
          mealSlot: a.mealSlot as MealSlot,
          amount: a.amount as number,
          unitGuid: a.unitGuid as string | undefined,
          time: a.time as string | undefined,
        });
        return json(result);
      }
      case 'add_recipe': {
        const result = await addRecipe({
          recipeId: a.recipeId as string,
          date: a.date as string,
          mealSlot: a.mealSlot as MealSlot,
          multiplier: a.multiplier as number | undefined,
          time: a.time as string | undefined,
        });
        return json(result);
      }
      case 'add_activity': {
        const result = await addActivity({
          activityId: a.activityId as string,
          date: a.date as string,
          duration: a.duration as number,
          durationUnit: a.durationUnit as 'min' | 'hour' | undefined,
          time: a.time as string | undefined,
        });
        return json(result);
      }

      default:
        return text(`Невідомий tool: ${name}`);
    }
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return { content: [{ type: 'text', text: `Помилка: ${message}` }], isError: true };
  }
});

function text(content: string) {
  return { content: [{ type: 'text', text: content }] };
}

function json(data: unknown) {
  return { content: [{ type: 'text', text: JSON.stringify(data, null, 2) }] };
}

async function initSession() {
  const restored = await client.loadSession();
  if (restored) {
    client.startKeepalive();
  }
  if (!restored && process.env.TABLYCJA_EMAIL && process.env.TABLYCJA_PASSWORD) {
    try {
      await login(process.env.TABLYCJA_EMAIL, process.env.TABLYCJA_PASSWORD);
    } catch (err) {
      process.stderr.write(`Auto-login failed: ${err}\n`);
    }
  }
}

async function startHttp(port: number) {
  const app = express();
  const apiKey = process.env.MCP_API_KEY ?? '';

  // Зберігаємо активні SSE транспорти по sessionId
  const transports = new Map<string, SSEServerTransport>();

  app.use((req, res, next) => {
    if (apiKey && req.headers['x-api-key'] !== apiKey) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }
    next();
  });

  // Клієнт підключається і отримує SSE стрім
  app.get('/sse', async (req, res) => {
    const transport = new SSEServerTransport('/message', res);
    transports.set(transport.sessionId, transport);
    res.on('close', () => transports.delete(transport.sessionId));
    await server.connect(transport);
  });

  // Клієнт надсилає повідомлення
  app.post('/message', express.json(), async (req, res) => {
    const sessionId = req.query['sessionId'] as string;
    const transport = transports.get(sessionId);
    if (!transport) {
      res.status(404).json({ error: 'Session not found' });
      return;
    }
    await transport.handlePostMessage(req, res);
  });

  app.get('/health', (_req, res) => res.json({ status: 'ok' }));

  app.listen(port, () => {
    process.stderr.write(`tablycja-mcp HTTP server listening on port ${port}\n`);
  });
}

async function main() {
  await initSession();

  const port = process.env.PORT ? parseInt(process.env.PORT) : null;

  if (port) {
    // Railway / remote режим
    await startHttp(port);
  } else {
    // Локальний режим для Claude Desktop
    const transport = new StdioServerTransport();
    await server.connect(transport);
    process.stderr.write('tablycja-mcp stdio started\n');
  }
}

main().catch((err) => {
  process.stderr.write(`Fatal: ${err}\n`);
  process.exit(1);
});
