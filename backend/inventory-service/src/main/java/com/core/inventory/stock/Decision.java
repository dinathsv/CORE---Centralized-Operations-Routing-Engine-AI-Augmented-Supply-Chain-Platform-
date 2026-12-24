package com.core.inventory.stock;

import jakarta.validation.constraints.*;

record Decision(@Positive Long itemId, @NotBlank @Size(max = 100) String sku,
                @Positive @Max(1_000_000_000) int quantity, @NotNull Allocation.State state) {}
