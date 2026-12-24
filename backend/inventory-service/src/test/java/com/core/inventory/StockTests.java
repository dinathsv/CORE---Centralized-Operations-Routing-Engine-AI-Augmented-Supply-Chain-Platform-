package com.core.inventory;

import com.core.inventory.api.InventoryRequest;
import com.core.inventory.service.InventoryService;
import com.core.inventory.stock.MovementRepository;
import com.core.inventory.stock.StockMovement;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;

import static com.core.inventory.stock.StockMovement.Type.*;
import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
@Transactional
class StockTests {
    @Autowired MockMvc mvc;
    @Autowired InventoryService service;
    @Autowired MovementRepository movements;
    long id;

    @BeforeEach
    void create() {
        movements.deleteAll();
        id = service.create(new InventoryRequest("A+B", "Tape", null, 8, BigDecimal.ONE)).getId();
    }

    private ResultActions apply(long orderId, String state) throws Exception {
        return mvc.perform(put("/internal/allocations/" + orderId).contentType("application/json")
                .content("""
                        {"itemId":%d,"sku":"A+B","quantity":5,"state":"%s"}
                        """.formatted(id, state)));
    }

    private void balances(int onHand, int reserved) throws Exception {
        mvc.perform(get("/inventory/" + id)).andExpect(status().isOk())
                .andExpect(jsonPath("$.quantity").value(onHand))
                .andExpect(jsonPath("$.reserved").value(reserved))
                .andExpect(jsonPath("$.available").value(onHand - reserved));
    }

    @Test
    void reservationsProtectStockAndRetriesCannotDoubleShip() throws Exception {
        mvc.perform(get("/internal/items").param("sku", "A+B")).andExpect(jsonPath("$.id").value(id));
        apply(1, "RESERVED").andExpect(status().isNoContent());
        apply(1, "RESERVED").andExpect(status().isNoContent());
        balances(8, 5);
        apply(2, "RESERVED").andExpect(status().isConflict());
        mvc.perform(delete("/inventory/" + id)).andExpect(status().isConflict());
        mvc.perform(put("/inventory/" + id).contentType("application/json")
                .content("""
                        {"sku":"A+B","name":"Tape","quantity":4,"price":1}
                        """)).andExpect(status().isConflict());
        apply(1, "SHIPPED").andExpect(status().isNoContent());
        apply(1, "SHIPPED").andExpect(status().isNoContent());
        apply(1, "RELEASED").andExpect(status().isConflict());
        balances(3, 0);
        assertThat(movements.findAll()).extracting(StockMovement::getType)
                .containsExactlyInAnyOrder(OPENING, RESERVATION, SHIPMENT);
    }

    @Test
    void onlyLegacyOrdersMayShipWithoutAnExistingReservation() throws Exception {
        apply(1, "SHIPPED").andExpect(status().isConflict());
        for (int attempt = 0; attempt < 2; attempt++) {
            mvc.perform(put("/internal/allocations/2").contentType("application/json")
                    .content("""
                            {"sku":"A+B","quantity":5,"state":"SHIPPED"}
                            """)).andExpect(status().isNoContent());
        }
        balances(3, 0);
    }

    @Test
    void reusedSkuCannotRedirectAPendingOrder() throws Exception {
        mvc.perform(delete("/inventory/" + id)).andExpect(status().isNoContent());
        var replacement = service.create(new InventoryRequest("A+B", "New", null, 9, BigDecimal.ONE));
        apply(1, "RESERVED").andExpect(status().isConflict());
        apply(1, "RELEASED").andExpect(status().isNoContent());
        assertThat(service.findById(replacement.getId()).getAvailable()).isEqualTo(9);
    }

    @Test
    void cancellationReleasesOnceAndBlocksLateReservations() throws Exception {
        apply(1, "RESERVED").andExpect(status().isNoContent());
        apply(1, "RELEASED").andExpect(status().isNoContent());
        apply(1, "RELEASED").andExpect(status().isNoContent());
        apply(2, "RELEASED").andExpect(status().isNoContent());
        apply(2, "RESERVED").andExpect(status().isConflict());
        balances(8, 0);
        assertThat(movements.count()).isEqualTo(3);
    }

    @Test
    void receiptsAreIdempotentAndKeepHistoryAfterDeletion() throws Exception {
        String receipt = """
                {"itemId":%d,"quantity":4,"reference":"PO-11","receiptId":"79d891b0-8aab-474f-b7b8-108abc3fe30d"}
                """.formatted(id);
        for (int i = 0; i < 2; i++) {
            mvc.perform(post("/inventory/receipts").contentType("application/json").content(receipt))
                    .andExpect(status().isCreated()).andExpect(jsonPath("$.onHand").value(12));
        }
        balances(12, 0);
        mvc.perform(post("/inventory/receipts").contentType("application/json").content(receipt.replace("PO-11", "PO-12")))
                .andExpect(status().isConflict());
        mvc.perform(post("/inventory/receipts").contentType("application/json").content("{}"))
                .andExpect(status().isBadRequest());
        mvc.perform(delete("/inventory/" + id).param("revision", "0")).andExpect(status().isConflict());
        mvc.perform(delete("/inventory/" + id)).andExpect(status().isNoContent());
        mvc.perform(get("/inventory/movements")).andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(3))
                .andExpect(jsonPath("$[0].quantityChange").value(-12))
                .andExpect(jsonPath("$[1].reference").value("PO-11"));
    }
}
