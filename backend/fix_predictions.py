import asyncio
from sqlalchemy import text
from app.database import AsyncSessionLocal

async def f():
    async with AsyncSessionLocal() as db:
        await db.execute(text('DELETE FROM predictions'))
        await db.commit()
        print('Deleted ALL predictions')

if __name__ == '__main__':
    asyncio.run(f())
