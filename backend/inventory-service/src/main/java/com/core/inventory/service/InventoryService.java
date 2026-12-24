package com.core.inventory.service;

import com.core.inventory.api.InventoryRequest;
import com.core.inventory.events.EventOutbox;
import com.core.inventory.model.InventoryItem;
import com.core.inventory.repository.InventoryRepository;
import com.core.inventory.stock.MovementRepository;
import com.core.inventory.stock.StockMovement;
import org.springframework.data.domain.Sort;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;
import java.util.List;

import static com.core.inventory.stock.StockMovement.Type.*;

@Service
@Transactional(readOnly = true)
public class InventoryService {
    private final InventoryRepository repository;
    private final EventOutbox eventOutbox;
    private final MovementRepository movements;

    public InventoryService(InventoryRepository repository, EventOutbox eventOutbox, MovementRepository movements) {
        this.movements = movements;
        this.repository = repository;
        this.eventOutbox = eventOutbox;
    }

    public List<InventoryItem> findAll() {
        return repository.findAll(Sort.by("id").descending());
    }

    public InventoryItem findById(Long id) {
        return repository.findById(id).orElseThrow(() ->
                new ResponseStatusException(HttpStatus.NOT_FOUND, "Inventory item not found: " + id));
    }

    @Transactional
    public InventoryItem create(InventoryRequest request) {
        String sku = request.sku().trim();
        if (repository.findBySku(sku).isPresent()) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "An item with SKU " + sku + " already exists.");
        }
        InventoryItem item = new InventoryItem();
        item.setSku(sku);
        item.setName(request.name().trim());
        item.setDescription(request.description());
        item.setQuantity(request.quantity());
        item.setPrice(request.price());
        InventoryItem saved = repository.saveAndFlush(item);
        movements.save(StockMovement.count(saved, OPENING, saved.getQuantity()));
        eventOutbox.enqueue("CREATED", "inventory", saved.getId(), saved);
        return saved;
    }

    @Transactional
    public InventoryItem update(Long id, InventoryRequest request, Long revision) {
        InventoryItem item = forWrite(id, revision);
        if (request.quantity() < item.getReserved()) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "On-hand stock cannot fall below reserved units.");
        }
        if (item.getReserved() > 0 && !item.getSku().equals(request.sku().trim())) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Cannot rename a SKU with reserved stock.");
        }
        int change = request.quantity() - item.getQuantity();
        String sku = request.sku().trim();
        repository.findBySku(sku).filter(other -> !other.getId().equals(id)).ifPresent(other -> {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "An item with SKU " + sku + " already exists.");
        });
        item.setSku(sku);
        item.setName(request.name().trim());
        item.setDescription(request.description());
        item.setQuantity(request.quantity());
        item.setPrice(request.price());
        InventoryItem saved = repository.saveAndFlush(item);
        if (change != 0) movements.save(StockMovement.count(saved, ADJUSTMENT, change));
        eventOutbox.enqueue("UPDATED", "inventory", saved.getId(), saved);
        return saved;
    }

    private InventoryItem forWrite(Long id, Long revision) {
        InventoryItem item = repository.findLockedById(id).orElseThrow(() ->
                new ResponseStatusException(HttpStatus.NOT_FOUND, "Inventory item not found: " + id));
        if (revision != null && !revision.equals(item.getVersion())) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Stock changed. Refresh before editing this item.");
        }
        return item;
    }

    @Transactional
    public void delete(Long id, Long revision) {
        InventoryItem item = forWrite(id, revision);
        if (item.getReserved() > 0) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Ship or cancel reserved orders before deleting this product.");
        }
        movements.save(StockMovement.count(item, REMOVAL, -item.getQuantity()));
        eventOutbox.enqueue("DELETED", "inventory", item.getId(), item);
        repository.delete(item);
    }
}
