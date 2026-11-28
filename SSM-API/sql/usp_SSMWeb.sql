/*
  Procedures SSM-API calls where the desktop application has no SQL yet (frmSSMProductionsLOTReport, frmSSMDialogCheckFaultLOT,
  frmSSMItem, frmSSMRecipe, button ERP Production Order). Run this script in the database of each factory, then replace the
  RAISERROR of each procedure by the query on the PCS / ERP tables of that factory.

  Until a procedure exists, the page shows "CSDL nhà máy chưa có thủ tục ...". Until its query is written, the page shows the
  message of its RAISERROR. The commented SELECT of each procedure lists the columns the page reads (names and types);
  more columns are allowed, missing ones show empty.

  Dates: @FromDate / @ToDate are the first and the last day chosen (00:00), as the desktop gives them to its procedures:
  filter with  >= @FromDate AND < DATEADD(DAY, 1, @ToDate).
*/

-- ---------------------------------------------------------------------------------------------------------------------
-- Lô sản xuất PCS: lots of the date range.
-- Status: 0 Kế hoạch, 1 Đang sản xuất, 2 Hoàn tất, 3 Có lỗi, 9 Đã hủy.
IF OBJECT_ID('dbo.usp_SSMWeb_ProductionLots', 'P') IS NOT NULL DROP PROCEDURE dbo.usp_SSMWeb_ProductionLots;
GO
CREATE PROCEDURE dbo.usp_SSMWeb_ProductionLots
  @FromDate DATETIME, @ToDate DATETIME, @ItemCode NVARCHAR(50) = NULL, @LotNumber NVARCHAR(50) = NULL, @Status INT = NULL
AS
BEGIN
  SET NOCOUNT ON;
  RAISERROR(N'usp_SSMWeb_ProductionLots: chưa viết truy vấn lô sản xuất cho CSDL PCS của nhà máy này', 16, 1);
  /*
  SELECT LotNumber      NVARCHAR(50),   -- key of the lot
         ProductionDate DATETIME,
         ItemCode       NVARCHAR(50),   -- finished product
         ItemName       NVARCHAR(250),
         RecipeCode     NVARCHAR(50),
         Version        INT,
         Line           NVARCHAR(50),
         PlannedBatches INT, DoneBatches INT,
         PlannedQty     DECIMAL(18,3),  -- kg
         ActualQty      DECIMAL(18,3),  -- kg
         Faults         INT,            -- dosings over 20% or missing
         Status         INT
  FROM ...
  WHERE ProductionDate >= @FromDate AND ProductionDate < DATEADD(DAY, 1, @ToDate)
    AND (@ItemCode IS NULL OR ItemCode LIKE N'%' + @ItemCode + N'%' OR ItemName LIKE N'%' + @ItemCode + N'%')
    AND (@LotNumber IS NULL OR LotNumber LIKE N'%' + @LotNumber + N'%')
    AND (@Status IS NULL OR Status = @Status)
  ORDER BY ProductionDate DESC;
  */
END
GO

-- Batches of a lot ("List batches").
IF OBJECT_ID('dbo.usp_SSMWeb_ProductionBatches', 'P') IS NOT NULL DROP PROCEDURE dbo.usp_SSMWeb_ProductionBatches;
GO
CREATE PROCEDURE dbo.usp_SSMWeb_ProductionBatches @LotNumber NVARCHAR(50)
AS
BEGIN
  SET NOCOUNT ON;
  RAISERROR(N'usp_SSMWeb_ProductionBatches: chưa viết truy vấn mẻ cho CSDL PCS của nhà máy này', 16, 1);
  /*
  SELECT IdBatch INT, BatchNo INT, LotNumber NVARCHAR(50), StartTime DATETIME, EndTime DATETIME,
         Target DECIMAL(18,3), Actual DECIMAL(18,3),   -- kg of the batch
         DeviationPct DECIMAL(9,2),                    -- (Actual - Target) / Target * 100
         MaxDev DECIMAL(9,2),                          -- largest |deviation %| of an ingredient
         Faults INT                                    -- ingredients over 20% or missing
  FROM ... WHERE LotNumber = @LotNumber ORDER BY BatchNo;
  */
END
GO

-- "Check fault LOT": 3 result sets: the batch, the lines of its recipe, the dosings of the batch.
IF OBJECT_ID('dbo.usp_SSMWeb_CheckFaultBatch', 'P') IS NOT NULL DROP PROCEDURE dbo.usp_SSMWeb_CheckFaultBatch;
GO
CREATE PROCEDURE dbo.usp_SSMWeb_CheckFaultBatch @LotNumber NVARCHAR(50), @IdBatch INT
AS
BEGIN
  SET NOCOUNT ON;
  RAISERROR(N'usp_SSMWeb_CheckFaultBatch: chưa viết truy vấn kiểm tra lỗi mẻ cho CSDL PCS của nhà máy này', 16, 1);
  /*
  -- 1. the batch
  SELECT IdBatch, BatchNo, LotNumber, RecipeCode, Version, ItemCode, ItemName, StartTime, EndTime FROM ... ;
  -- 2. "List of production materials formula"
  SELECT LineNum INT, ItemCode, ItemName, Pct DECIMAL(9,3), Target DECIMAL(18,3), Scale NVARCHAR(50), Silo NVARCHAR(50) FROM ... ;
  -- 3. "List of production materials": one row per dosing (the API computes Result: Đạt / Vượt dung sai / Lỗi / Thiếu)
  SELECT DateTime DATETIME, ItemCode, ItemName, Scale, Silo, Target DECIMAL(18,3), Actual DECIMAL(18,3), DeviationPct DECIMAL(9,2) FROM ... ;
  */
END
GO

-- ---------------------------------------------------------------------------------------------------------------------
-- Vật tư ERP (frmSSMItem). ItemType: RM raw material, FG finished good, PK packing. The API pages the rows.
IF OBJECT_ID('dbo.usp_SSMWeb_ERPItems', 'P') IS NOT NULL DROP PROCEDURE dbo.usp_SSMWeb_ERPItems;
GO
CREATE PROCEDURE dbo.usp_SSMWeb_ERPItems @Code NVARCHAR(50) = NULL, @Name NVARCHAR(100) = NULL, @ItemType NVARCHAR(10) = NULL
AS
BEGIN
  SET NOCOUNT ON;
  RAISERROR(N'usp_SSMWeb_ERPItems: chưa viết truy vấn vật tư ERP cho nhà máy này', 16, 1);
  /*
  SELECT Code NVARCHAR(50), Name NVARCHAR(250), UOM NVARCHAR(20), ItemGroup NVARCHAR(100), ItemType NVARCHAR(10),
         Active INT, SyncDate DATETIME, SyncWho NVARCHAR(50)
  FROM ... ORDER BY Code;
  */
END
GO

-- Công thức ERP (frmSSMRecipe): "List version of recipe".
IF OBJECT_ID('dbo.usp_SSMWeb_ERPRecipes', 'P') IS NOT NULL DROP PROCEDURE dbo.usp_SSMWeb_ERPRecipes;
GO
CREATE PROCEDURE dbo.usp_SSMWeb_ERPRecipes @Code NVARCHAR(50) = NULL
AS
BEGIN
  SET NOCOUNT ON;
  RAISERROR(N'usp_SSMWeb_ERPRecipes: chưa viết truy vấn công thức ERP cho nhà máy này', 16, 1);
  /*
  SELECT RecipeCode NVARCHAR(50), RecipeName NVARCHAR(250), ItemCode NVARCHAR(50), Version INT, BatchSize DECIMAL(18,3),
         ValidFrom DATETIME, Active INT, Lines INT, SyncDate DATETIME
  FROM ... ORDER BY RecipeCode, Version;
  */
END
GO

-- Lines of a recipe version: 2 result sets, raw materials (layoutRM) then packing (LayoutPacking).
IF OBJECT_ID('dbo.usp_SSMWeb_ERPRecipeDetail', 'P') IS NOT NULL DROP PROCEDURE dbo.usp_SSMWeb_ERPRecipeDetail;
GO
CREATE PROCEDURE dbo.usp_SSMWeb_ERPRecipeDetail @RecipeCode NVARCHAR(50), @Version INT
AS
BEGIN
  SET NOCOUNT ON;
  RAISERROR(N'usp_SSMWeb_ERPRecipeDetail: chưa viết truy vấn chi tiết công thức cho nhà máy này', 16, 1);
  /*
  SELECT LineNum INT, ItemCode, ItemName, Pct DECIMAL(9,3), Qty DECIMAL(18,3), UOM, Scale, Silo FROM ... ;   -- raw materials
  SELECT LineNum INT, ItemCode, ItemName, UOM, Qty DECIMAL(18,3) FROM ... ;                                  -- packing
  */
END
GO

-- Lệnh sản xuất ERP (button ERP Production Order). Status: P planned, R released, L closed, C cancelled.
IF OBJECT_ID('dbo.usp_SSMWeb_ERPProductionOrders', 'P') IS NOT NULL DROP PROCEDURE dbo.usp_SSMWeb_ERPProductionOrders;
GO
CREATE PROCEDURE dbo.usp_SSMWeb_ERPProductionOrders @FromDate DATETIME, @ToDate DATETIME, @Status NVARCHAR(5) = NULL
AS
BEGIN
  SET NOCOUNT ON;
  RAISERROR(N'usp_SSMWeb_ERPProductionOrders: chưa viết truy vấn lệnh sản xuất ERP cho nhà máy này', 16, 1);
  /*
  SELECT DocEntry INT, DocNum NVARCHAR(50), ItemCode, ItemName, RecipeCode, Version INT, PlannedQty DECIMAL(18,3),
         CompletedQty DECIMAL(18,3), UOM, StartDate DATETIME, DueDate DATETIME, LotNumber NVARCHAR(50), Status NVARCHAR(5),
         Warehouse NVARCHAR(20), SyncDate DATETIME
  FROM ... WHERE StartDate >= @FromDate AND StartDate < DATEADD(DAY, 1, @ToDate) AND (@Status IS NULL OR Status = @Status)
  ORDER BY StartDate DESC;
  */
END
GO

-- "Sync Item" / "Sync": copies the ERP into SSM. @Kind = items | recipes | orders. Returns one row: Count, SyncDate.
IF OBJECT_ID('dbo.usp_SSMWeb_ERPSync', 'P') IS NOT NULL DROP PROCEDURE dbo.usp_SSMWeb_ERPSync;
GO
CREATE PROCEDURE dbo.usp_SSMWeb_ERPSync @Kind NVARCHAR(20), @UserName NVARCHAR(50)
AS
BEGIN
  SET NOCOUNT ON;
  RAISERROR(N'usp_SSMWeb_ERPSync: chưa viết đồng bộ ERP cho nhà máy này', 16, 1);
  /* ... copy, then:  SELECT @@ROWCOUNT AS Count, GETDATE() AS SyncDate; */
END
GO
