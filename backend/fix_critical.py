import asyncio
from sqlalchemy import text
from app.database import AsyncSessionLocal

async def main():
    async with AsyncSessionLocal() as db:
        await db.execute(text("UPDATE shipments SET risk_level = 'High' WHERE risk_level = 'Critical'"))
        await db.execute(text("UPDATE predictions SET risk_level = 'High' WHERE risk_level = 'Critical'"))
        await db.commit()
        print("Updated existing 'Critical' risk levels to 'High'.")

if __name__ == "__main__":
    asyncio.run(main())
